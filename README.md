# 📚 SOP Wiki — 轻量级团队知识中心

> 零依赖 · 一键启动 · Markdown · 全文搜索 · 三级权限

## 5 秒启动

```bash
npm install && npm run seed && npm start
```

浏览器打开 **http://localhost:3000**，用 `admin / admin123` 登录。

## 项目结构

```
sop-wiki/
├── server.js          # Express 服务端（路由 + 中间件 + 认证）
├── db.js              # 数据库层（sql.js WASM 版 SQLite）
├── seed.js            # 种子数据（3 用户 + 5 分类 + 20 篇 SOP）
├── scripts/
│   ├── import-sql-functions.js   # 飞书：导入 StarRocks SQL 函数文档
│   ├── import-sql-refs.js        # 飞书：导入 StarRocks SQL 参考文档
│   ├── import-table-design.js    # 飞书：导入 StarRocks 表设计文档
│   └── add-crosslinks.js         # 飞书：文档间自动建立超链接
├── package.json
├── public/
│   └── style.css      # 全局样式
└── views/
    ├── _header.ejs    # 公共头部（导航栏 + 布局）
    ├── _footer.ejs    # 公共尾部
    ├── index.ejs      # Dashboard 工作台
    ├── list.ejs       # 文档列表（支持分类筛选）
    ├── document.ejs   # 文档详情（Markdown 渲染）
    ├── edit.ejs       # 新建/编辑文档
    ├── search.ejs     # 全文搜索结果
    ├── login.ejs      # 登录
    ├── register.ejs   # 注册
    ├── categories.ejs # 分类管理（仅 admin）
    ├── users.ejs      # 用户管理（仅 admin）
    └── error.ejs      # 错误页面
```

## 功能清单

| 模块 | 功能 | 路由 |
|------|------|------|
| 认证 | 注册、登录、登出、Session 管理 | `/login` `/register` `/logout` |
| Dashboard | 统计卡片 + 最近文档 + 分类概览 | `/` |
| 文档 | 列表、详情、新建、编辑、删除 | `/docs` `/docs/:slug` `/docs/new` `/docs/:slug/edit` |
| 搜索 | 全文搜索（LIKE + 关键词高亮） | `/search?q=关键词` |
| 分类 | 查看、创建、删除（仅 admin） | `/categories` |
| 用户管理 | 角色变更（仅 admin） | `/admin/users` |

## 权限模型

| 角色 | 查看文档 | 新建/编辑文档 | 删除文档 | 管理用户 | 管理分类 |
|------|:--:|:--:|:--:|:--:|:--:|
| admin | ✅ | ✅ | ✅ | ✅ | ✅ |
| editor | ✅ | ✅ | ❌ | ❌ | ❌ |
| viewer | ✅ | ❌ | ❌ | ❌ | ❌ |

- **第一个注册的用户**自动成为 admin
- 后续注册的用户默认为 viewer，需 admin 手动提权

## 飞书知识库同步工具

`sop-wiki` 同时包含一套飞书知识库导入脚本，用于将 GitHub 开源文档批量同步到飞书 Wiki：

| 脚本 | 功能 |
|------|------|
| `import-sql-functions.js` | 导入 StarRocks SQL 函数文档 |
| `import-sql-refs.js` | 导入 StarRocks SQL 参考文档 |
| `import-table-design.js` | 导入 StarRocks 表设计文档 |
| `add-crosslinks.js` | 扫描文档中的文本引用，自动替换为飞书超链接 |

```bash
# 使用前先设置环境变量
export LARK_APP_ID=cli_xxxx
export LARK_APP_SECRET=xxxx
export FEISHU_TOKEN=t-g1047xxxx

node scripts/import-table-design.js
```

## 预置种子数据

### 测试账号

| 用户名 | 密码 | 角色 |
|--------|------|------|
| `admin` | `admin123` | 管理员 |
| `zhangsan` | `editor123` | 编辑者 |
| `lisi` | `viewer123` | 观察者 |

### 20 篇 SOP（5 分类 × 4 篇）

| 分类 | 文档 |
|------|------|
| IT 运维 | 服务器上线、数据库备份与恢复、监控告警响应、SSL 证书更新 |
| 人力资源 | 新员工入职、员工离职、考勤请假、绩效考核 |
| 信息安全 | 密码管理策略、访问控制、安全事件响应、数据分类保护 |
| 开发规范 | Git 提交规范、Code Review 标准、生产发布流程、API 设计规范 |
| 行政管理 | 办公设备申领、会议室使用、差旅报销、访客接待 |

重新注入种子数据：`npm run seed`（会清空已有数据）

## 技术栈

| 组件 | 选型 | 说明 |
|------|------|------|
| 运行时 | Node.js v18+ | 无框架依赖，纯 Express |
| 数据库 | sql.js (SQLite WASM) | 零原生编译，数据存单文件 `wiki.db` |
| 模板引擎 | EJS | 服务端渲染，无需前端构建 |
| Markdown | marked | GFM 风格，支持表格/代码块/任务列表 |
| 密码加密 | bcryptjs | 10 轮 salt |
| 会话 | express-session | 内存存储，24h 过期 |
| 样式 | 原生 CSS | 无 CSS 框架，响应式布局 |

## 常见操作

### 修改端口
```bash
PORT=8080 npm start
```

### 重置所有数据
```bash
npm run seed
```

### 查看数据库内容
```bash
node -e "const db=require('./db');db.initDb().then(()=>{console.log(db.listDocuments())})"
```

## 与原项目 Outline 的对比

| 维度 | Outline | 此轻量版 |
|------|---------|----------|
| 部署 | 6 容器 (PG+Redis+MinIO+OIDC+SMTP+Nginx) | 1 命令 `npm start` |
| 认证 | 强制 OIDC（无邮箱密码） | 内置注册/登录 |
| 存储 | 强制 S3/MinIO | 本地 SQLite 文件 |
| 实时协作 | ✅ | ❌ |
| 学习成本 | 高（2-4 小时部署） | 低（30 秒启动） |
| 适用场景 | 10+ 人团队、生产环境 | 个人/小团队、演示/Demo |
