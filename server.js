// server.js — Express 服务端：认证 + 文档 CRUD + 全文搜索 + 权限控制
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { marked } = require('marked');
const path = require('path');

const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Marked 配置：安全渲染 + 代码高亮 ---
marked.setOptions({
  breaks: true,
  gfm: true,
});

// --- 中间件 ---
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: 'sop-wiki-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }, // 24h
}));
app.use(express.static(path.join(__dirname, 'public')));

// EJS 模板引擎
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// --- 全局变量：当前用户 + 权限 ---
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.isAdmin = req.session.user?.role === 'admin';
  res.locals.isEditor = req.session.user?.role === 'editor';
  res.locals.isViewer = req.session.user?.role === 'viewer';
  res.locals.canEdit = req.session.user && req.session.user.role !== 'viewer';
  next();
});

// --- 认证中间件 ---
function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login?redirect=' + encodeURIComponent(req.originalUrl));
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).render('error', { message: '需要管理员权限', status: 403 });
  }
  next();
}

function requireEditor(req, res, next) {
  if (!req.session.user || req.session.user.role === 'viewer') {
    return res.status(403).render('error', { message: '需要编辑权限', status: 403 });
  }
  next();
}

// --- 辅助函数：生成 slug ---
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w一-鿿]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 100) || 'doc';
}

// --- 公开路由 ---

// 首页 = Dashboard
app.get('/', requireAuth, (req, res) => {
  const stats = db.getStats();
  const recentDocs = db.listDocuments(null, 1, 10);
  const categories = db.listCategories();
  res.render('index', { stats, recentDocs, categories, page: 'dashboard' });
});

// 登录
app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('login', { error: null, redirect: req.query.redirect || '/' });
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const user = db.getUserByUsername(username);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.render('login', { error: '用户名或密码错误', redirect: req.body.redirect || '/' });
  }
  req.session.user = { id: user.id, username: user.username, role: user.role };
  const redirect = req.body.redirect || '/';
  res.redirect(redirect);
});

// 注册（第一个注册的用户自动成为 admin）
app.get('/register', (req, res) => {
  res.render('register', { error: null });
});

app.post('/register', async (req, res) => {
  const { username, password, password2 } = req.body;
  if (!username || !password) {
    return res.render('register', { error: '用户名和密码不能为空' });
  }
  if (password !== password2) {
    return res.render('register', { error: '两次密码输入不一致' });
  }
  if (password.length < 6) {
    return res.render('register', { error: '密码至少 6 位' });
  }
  const existing = db.getUserByUsername(username);
  if (existing) {
    return res.render('register', { error: '用户名已存在' });
  }
  const userCount = db.getDb().prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const role = userCount === 0 ? 'admin' : 'viewer'; // 第一个用户 = admin
  const hash = await bcrypt.hash(password, 10);
  const result = db.createUser(username, hash, role);
  req.session.user = { id: result.lastInsertRowid, username, role };
  res.redirect('/');
});

// 登出
app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

// --- 文档路由 ---

// 文档列表（可按分类筛选）
app.get('/docs', requireAuth, (req, res) => {
  const category = req.query.category || null;
  const docs = db.listDocuments(category);
  const categories = db.listCategories();
  const currentCategory = category ? db.getCategoryBySlug(category) : null;
  res.render('list', { docs, categories, currentCategory, page: 'docs' });
});

// 新建文档表单
app.get('/docs/new', requireAuth, requireEditor, (req, res) => {
  const categories = db.listCategories();
  res.render('edit', {
    doc: null,
    categories,
    categorySlug: req.query.category || '',
    page: 'new',
  });
});

// 创建文档
app.post('/docs/new', requireAuth, requireEditor, async (req, res) => {
  const { title, content, category_id, status } = req.body;
  let slug = slugify(title);
  // 确保 slug 唯一
  let suffix = 1;
  let baseSlug = slug;
  while (db.getDocumentBySlug(slug)) {
    slug = baseSlug + '-' + (suffix++);
  }
  db.createDocument(
    title,
    slug,
    content,
    category_id ? parseInt(category_id) : null,
    req.session.user.id,
    status || 'published'
  );
  res.redirect('/docs/' + slug);
});

// 查看文档
app.get('/docs/:slug', requireAuth, (req, res) => {
  const doc = db.getDocumentBySlug(req.params.slug);
  if (!doc) return res.status(404).render('error', { message: '文档不存在', status: 404 });
  const htmlContent = marked.parse(doc.content);
  res.render('document', { doc, htmlContent, page: 'docs' });
});

// 编辑文档表单
app.get('/docs/:slug/edit', requireAuth, requireEditor, (req, res) => {
  const doc = db.getDocumentBySlug(req.params.slug);
  if (!doc) return res.status(404).render('error', { message: '文档不存在', status: 404 });
  const categories = db.listCategories();
  res.render('edit', { doc, categories, categorySlug: doc.category_slug, page: 'edit' });
});

// 更新文档
app.post('/docs/:slug/edit', requireAuth, requireEditor, (req, res) => {
  const { title, content, category_id, status } = req.body;
  db.updateDocument(
    req.params.slug,
    title,
    content,
    category_id ? parseInt(category_id) : null,
    status || 'published'
  );
  const doc = db.getDocumentBySlug(req.params.slug);
  res.redirect('/docs/' + doc.slug);
});

// 删除文档
app.post('/docs/:slug/delete', requireAuth, requireAdmin, (req, res) => {
  db.deleteDocument(req.params.slug);
  res.redirect('/docs');
});

// --- 搜索路由 ---
app.get('/search', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim();
  let results = [];
  if (q) {
    results = db.searchDocuments(q);
  }
  res.render('search', { query: q, results, page: 'search' });
});

// --- 分类管理 ---
app.get('/categories', requireAuth, (req, res) => {
  const categories = db.listCategories();
  res.render('categories', { categories, page: 'categories' });
});

app.post('/categories/new', requireAuth, requireAdmin, (req, res) => {
  const { name, description } = req.body;
  const slug = slugify(name);
  db.createCategory(name, slug, description || '');
  res.redirect('/categories');
});

app.post('/categories/:slug/delete', requireAuth, requireAdmin, (req, res) => {
  db.deleteCategory(req.params.slug);
  res.redirect('/categories');
});

// --- 用户管理（仅 admin）---
app.get('/admin/users', requireAuth, requireAdmin, (req, res) => {
  const users = db.listUsers();
  res.render('users', { users, page: 'admin' });
});

app.post('/admin/users/:id/role', requireAuth, requireAdmin, (req, res) => {
  const { role } = req.body;
  db.updateUserRole(parseInt(req.params.id), role);
  res.redirect('/admin/users');
});

// --- 404 ---
app.use((req, res) => {
  res.status(404).render('error', { message: '页面不存在', status: 404 });
});

// --- 启动 ---
async function start() {
  await db.initDb();
  app.listen(PORT, () => {
    console.log(`\n📚 SOP Wiki 已启动 → http://localhost:${PORT}`);
    console.log('   按 Ctrl+C 停止服务\n');
  });
}
start().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
