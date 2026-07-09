// db.js — SQLite 数据库（sql.js WASM 版，零原生依赖）
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'wiki.db');

let db = null;
let SQL = null;

// --- 初始化 ---
async function initDb() {
  if (db) return db;
  SQL = await initSqlJs();

  // 尝试从文件加载已有数据库
  try {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } catch {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON');
  migrate();
  return db;
}

function getDb() {
  if (!db) throw new Error('数据库未初始化，请先调用 await initDb()');
  return db;
}

// --- 持久化到文件 ---
function saveDb() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

// --- 辅助：将 sql.js 结果行转为对象 ---
function rowToObject(columns, values) {
  const obj = {};
  columns.forEach((col, i) => { obj[col] = values[i]; });
  return obj;
}

function execAndCollect(sql, params = []) {
  const d = getDb();
  // 将命名参数转换为 sql.js 的格式
  const stmt = d.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  const columns = stmt.getColumnNames();
  while (stmt.step()) {
    rows.push(rowToObject(columns, stmt.get()));
  }
  stmt.free();
  return rows;
}

function execOne(sql, params = []) {
  const rows = execAndCollect(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function execRun(sql, params = []) {
  const d = getDb();
  d.run(sql, params);
  // 获取 lastInsertRowid
  const result = d.exec('SELECT last_insert_rowid() AS id');
  const id = result[0].values[0][0];
  return { lastInsertRowid: id, changes: d.getRowsModified() };
}

// --- 迁移 ---
function migrate() {
  const d = getDb();
  d.run('PRAGMA journal_mode = WAL');
  d.run('PRAGMA foreign_keys = ON');

  d.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'viewer'
        CHECK(role IN ('admin','editor','viewer')),
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  d.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  d.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category_id INTEGER,
      author_id INTEGER,
      status TEXT DEFAULT 'published' CHECK(status IN ('draft','published','archived')),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id),
      FOREIGN KEY (author_id) REFERENCES users(id)
    )
  `);

  saveDb();
}

// --- 用户操作 ---
function createUser(username, passwordHash, role = 'viewer') {
  const result = execRun(
    'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
    [username, passwordHash, role]
  );
  saveDb();
  return result;
}

function getUserByUsername(username) {
  return execOne('SELECT * FROM users WHERE username = ?', [username]);
}

function getUserById(id) {
  return execOne('SELECT id, username, role, created_at FROM users WHERE id = ?', [id]);
}

function listUsers() {
  return execAndCollect('SELECT id, username, role, created_at FROM users ORDER BY id');
}

function updateUserRole(userId, role) {
  execRun('UPDATE users SET role = ? WHERE id = ?', [role, userId]);
  saveDb();
}

// --- 分类操作 ---
function createCategory(name, slug, description = '') {
  const result = execRun(
    'INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)',
    [name, slug, description]
  );
  saveDb();
  return result;
}

function listCategories() {
  return execAndCollect(
    `SELECT c.*, (SELECT COUNT(*) FROM documents d WHERE d.category_id = c.id) AS doc_count
     FROM categories c ORDER BY c.name`
  );
}

function getCategoryBySlug(slug) {
  return execOne('SELECT * FROM categories WHERE slug = ?', [slug]);
}

function deleteCategory(slug) {
  execRun('DELETE FROM categories WHERE slug = ?', [slug]);
  saveDb();
}

// --- 文档操作 ---
function createDocument(title, slug, content, categoryId, authorId, status = 'published') {
  const result = execRun(
    `INSERT INTO documents (title, slug, content, category_id, author_id, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [title, slug, content, categoryId, authorId, status]
  );
  saveDb();
  return result;
}

function updateDocument(slug, title, content, categoryId, status) {
  execRun(
    `UPDATE documents
     SET title = ?, content = ?, category_id = ?, status = ?,
         updated_at = datetime('now')
     WHERE slug = ?`,
    [title, content, categoryId, status, slug]
  );
  saveDb();
}

function getDocumentBySlug(slug) {
  return execOne(
    `SELECT d.*, u.username AS author_name, c.name AS category_name, c.slug AS category_slug
     FROM documents d
     LEFT JOIN users u ON u.id = d.author_id
     LEFT JOIN categories c ON c.id = d.category_id
     WHERE d.slug = ?`,
    [slug]
  );
}

function listDocuments(categorySlug = null, page = 1, limit = 20) {
  const offset = (page - 1) * limit;
  if (categorySlug) {
    return execAndCollect(
      `SELECT d.id, d.title, d.slug, d.status, d.updated_at, d.created_at,
              u.username AS author_name, c.name AS category_name, c.slug AS category_slug
       FROM documents d
       LEFT JOIN users u ON u.id = d.author_id
       LEFT JOIN categories c ON c.id = d.category_id
       WHERE c.slug = ?
       ORDER BY d.updated_at DESC
       LIMIT ? OFFSET ?`,
      [categorySlug, limit, offset]
    );
  }
  return execAndCollect(
    `SELECT d.id, d.title, d.slug, d.status, d.updated_at, d.created_at,
            u.username AS author_name, c.name AS category_name, c.slug AS category_slug
     FROM documents d
     LEFT JOIN users u ON u.id = d.author_id
     LEFT JOIN categories c ON c.id = d.category_id
     ORDER BY d.updated_at DESC
     LIMIT ? OFFSET ?`,
    [limit, offset]
  );
}

function deleteDocument(slug) {
  execRun('DELETE FROM documents WHERE slug = ?', [slug]);
  saveDb();
}

function getDocumentCount() {
  const row = execOne('SELECT COUNT(*) AS count FROM documents');
  return row ? row.count : 0;
}

// --- 全文搜索（LIKE 实现，20 篇 SOP 足够用）---
function searchDocuments(query, limit = 50) {
  // 清洗搜索词，构建 LIKE 模式
  const terms = query.trim().split(/\s+/).filter(t => t.length > 0);
  if (terms.length === 0) return [];

  // 构建 WHERE 子句：每个词在 title 或 content 中匹配
  const likeClauses = terms.map(() => '(d.title LIKE ? OR d.content LIKE ?)');
  const whereClause = likeClauses.join(' AND ');

  const params = [];
  terms.forEach(term => {
    params.push(`%${term}%`, `%${term}%`);
  });
  params.push(limit);

  const rows = execAndCollect(
    `SELECT d.id, d.title, d.slug, d.status, d.updated_at,
            u.username AS author_name, c.name AS category_name,
            d.content
     FROM documents d
     LEFT JOIN users u ON u.id = d.author_id
     LEFT JOIN categories c ON c.id = d.category_id
     WHERE ${whereClause}
     ORDER BY d.updated_at DESC
     LIMIT ?`,
    params
  );

  // 生成带高亮的摘要
  return rows.map(row => {
    let snippet = row.content || '';
    // 截取匹配关键词附近的文本
    const maxLen = 200;
    if (snippet.length > maxLen) {
      // 找到第一个匹配词的位置
      let firstMatch = snippet.length;
      terms.forEach(term => {
        const idx = snippet.toLowerCase().indexOf(term.toLowerCase());
        if (idx >= 0 && idx < firstMatch) firstMatch = idx;
      });
      const start = Math.max(0, firstMatch - 60);
      snippet = (start > 0 ? '...' : '') + snippet.substring(start, start + maxLen) + '...';
    }
    // 高亮关键词
    terms.forEach(term => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      snippet = snippet.replace(new RegExp(`(${escaped})`, 'gi'), '<mark>$1</mark>');
    });
    return { ...row, snippet };
  });
}

// --- 统计 ---
function getStats() {
  return {
    docCount: (execOne('SELECT COUNT(*) AS count FROM documents') || {count:0}).count,
    userCount: (execOne('SELECT COUNT(*) AS count FROM users') || {count:0}).count,
    categoryCount: (execOne('SELECT COUNT(*) AS count FROM categories') || {count:0}).count,
  };
}

module.exports = {
  initDb, getDb, saveDb,
  createUser, getUserByUsername, getUserById, listUsers, updateUserRole,
  createCategory, listCategories, getCategoryBySlug, deleteCategory,
  createDocument, updateDocument, getDocumentBySlug, listDocuments, deleteDocument, getDocumentCount,
  searchDocuments, getStats,
};
