// import-sql-refs.js — 导入表设计文档中引用的关联 SQL 参考文档
const SPACE_ID = '7614535197651913687';
const ROOT_TOKEN = 'Ix0XwQvUhiVyAFkskNIcG8ornad'; // 表设计与优化 v4.1 根节点
const RAW = 'https://raw.githubusercontent.com/StarRocks/starrocks/main/docs/zh';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// HTML 标签清洗（只匹配真实 HTML 元素，保留 SQL 占位符如 <table_name>）
const HTML_TAGS = /<\/?(table|thead|tbody|tfoot|tr|td|th|colgroup|col|caption|div|span|a|img|br|hr|p|h[1-6]|ul|ol|li|dl|dt|dd|pre|code|em|strong|b|i|u|s|sup|sub|blockquote|section|header|footer|nav|article|aside|main|figure|figcaption|details|summary|button|input|form|select|option|label|iframe|script|style|link|meta|head|body|html)(\s[^>]*)?\/?>/gi;

// ====== 飞书 API ======
async function feishu(method, path, body) {
  const opts = { method, signal: AbortSignal.timeout(20000), headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  return fetch(`https://open.feishu.cn/open-apis${path}`, opts).then(r => r.json());
}

async function createDoc(parentToken, title) {
  const d = await feishu('POST', `/wiki/v2/spaces/${SPACE_ID}/nodes`, { obj_type: 'docx', parent_node_token: parentToken || '', node_type: 'origin', title });
  return d.code === 0 ? { token: d.data.node.node_token, docId: d.data.node.obj_token, url: d.data.node.url } : null;
}

// ====== Markdown → Blocks ======
function mdToBlocks(md) {
  const content = md.replace(/^---[\s\S]*?\n---\n?/, '').trim();
  const lines = content.split('\n');
  const blocks = [];
  let buf = [], codeBuf = [], inCode = false;
  let skipH1 = true;

  function ft() {
    let t = buf.join('\n').trim();
    buf = [];
    if (!t) return;
    t = t.replace(HTML_TAGS, '')
         .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
         .replace(/!\[([^\]]*)\]\([^)]+\)/g, '[图：$1]')
         .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    if (t && t.length > 3) {
      blocks.push({ block_type: 2, text: { elements: [{ text_run: { content: t.substring(0, 4000), text_element_style: {} } }], style: {} } });
    }
  }
  function fc() {
    let c = codeBuf.join('\n').trim();
    codeBuf = [];
    if (!c) return;
    c = c.replace(HTML_TAGS, '');
    if (c) {
      blocks.push({ block_type: 14, code: { elements: [{ text_run: { content: c.substring(0, 4000), text_element_style: {} } }], style: { language: 30, wrap: true } } });
    }
  }

  for (const line of lines) {
    if (line.trim().startsWith('```')) { inCode ? fc() : ft(); inCode = !inCode; continue; }
    if (inCode) { codeBuf.push(line); continue; }
    if ((line.startsWith('# ') && skipH1) || line.startsWith('---')) { skipH1 = false; continue; }
    if (line.startsWith('## ')) { ft(); blocks.push({ block_type: 4, heading2: { elements: [{ text_run: { content: line.replace('## ', '').trim(), text_element_style: { bold: true } } }], style: {} } }); continue; }
    if (line.startsWith('### ')) { ft(); blocks.push({ block_type: 5, heading3: { elements: [{ text_run: { content: '▸ ' + line.replace('### ', '').trim(), text_element_style: { bold: true } } }], style: {} } }); continue; }
    buf.push(line);
  }
  ft();
  return blocks.filter(b => { if (b.text?.elements?.[0]?.text_run?.content) return b.text.elements[0].text_run.content.length > 5; return true; });
}

async function writeBlocks(docId, blocks) {
  for (let i = 0; i < blocks.length; i += 25) {
    const batch = blocks.slice(i, i + 25);
    const r = await feishu('POST', `/docx/v1/documents/${docId}/blocks/${docId}/children`, { children: batch, index: -1 });
    if (r.code !== 0) { console.log(`    ❌ batch ${i/25+1}: ${r.msg}`); return false; }
    if (i + 25 < blocks.length) await sleep(300);
  }
  return true;
}

// ====== 导入一个文档 ======
async function importOne(parentToken, filePath, title) {
  console.log(`  📥 ${title}`);
  try {
    const res = await fetch(`${RAW}/${filePath}`, {
      headers: { 'User-Agent': 'importer' }, signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) { console.log(`    ❌ HTTP ${res.status}`); return false; }
    const md = await res.text();
    const blocks = mdToBlocks(md);
    console.log(`    📊 ${md.length}B → ${blocks.length} 块`);

    const doc = await createDoc(parentToken, title);
    if (!doc) return false;

    if (await writeBlocks(doc.docId, blocks)) {
      console.log(`    ✅ ${doc.url}`);
      return true;
    }
  } catch (e) { console.log(`    ❌ ${e.message}`); }
  return false;
}

// ====== 文档清单 ======
const DOC_GROUPS = [
  {
    folder: '📝 DDL 表操作',
    docs: [
      ['sql-reference/sql-statements/table_bucket_part_index/CREATE_TABLE.md', 'CREATE TABLE'],
      ['sql-reference/sql-statements/table_bucket_part_index/ALTER_TABLE.md', 'ALTER TABLE'],
      ['sql-reference/sql-statements/table_bucket_part_index/SHOW_CREATE_TABLE.md', 'SHOW CREATE TABLE'],
      ['sql-reference/sql-statements/table_bucket_part_index/SHOW_PARTITIONS.md', 'SHOW PARTITIONS'],
      ['sql-reference/sql-statements/table_bucket_part_index/DROP_TABLE.md', 'DROP TABLE'],
      ['sql-reference/sql-statements/table_bucket_part_index/DESCRIBE.md', 'DESCRIBE'],
    ],
  },
  {
    folder: '📝 DML 数据操作',
    docs: [
      ['sql-reference/sql-statements/table_bucket_part_index/UPDATE.md', 'UPDATE'],
      ['sql-reference/sql-statements/table_bucket_part_index/DELETE.md', 'DELETE'],
      ['loading/InsertInto.md', 'INSERT'],
      ['loading/Loading_intro.md', '数据导入总览'],
      ['loading/Load_to_Primary_Key_tables.md', '主键表数据导入'],
    ],
  },
  {
    folder: '📝 索引与备份',
    docs: [
      ['sql-reference/sql-statements/table_bucket_part_index/CREATE_INDEX.md', 'CREATE INDEX'],
      ['sql-reference/sql-statements/table_bucket_part_index/DROP_INDEX.md', 'DROP INDEX'],
      ['sql-reference/sql-statements/table_bucket_part_index/SHOW_ALTER.md', 'SHOW ALTER TABLE'],
    ],
  },
];

// ====== 主流程 ======
async function main() {
  // 获取新 token
  console.log('🔑 获取飞书 Token...');
  const tokenRes = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: process.env.LARK_APP_ID, app_secret: process.env.LARK_APP_SECRET }),
  }).then(r => r.json());
  if (tokenRes.code !== 0) { console.error('Token failed'); return; }
  global.TOKEN = tokenRes.tenant_access_token;
  console.log('   ✅ Token 获取成功\n');

  // 检查根节点是否存在
  const checkRoot = await feishu('GET', `/wiki/v2/spaces/${SPACE_ID}/nodes?parent_node_token=${ROOT_TOKEN}&page_size=5`);
  if (checkRoot.code !== 0) { console.error('根节点不可达:', checkRoot.msg); return; }
  console.log('📂 根节点: 表设计与优化 v4.1\n');

  let totalDocs = 0;
  const startTime = Date.now();

  for (const group of DOC_GROUPS) {
    console.log(`\n📁 创建分类: ${group.folder}`);
    const folder = await createDoc(ROOT_TOKEN, group.folder);
    if (!folder) continue;
    await sleep(300);

    for (const [filePath, title] of group.docs) {
      const ok = await importOne(folder.token, filePath, title);
      if (ok) totalDocs++;
      await sleep(500);
    }
  }

  const elapsed = Math.round((Date.now() - startTime) / 1000);
  console.log('\n' + '='.repeat(60));
  console.log(`📊 导入完成！耗时 ${Math.floor(elapsed/60)}m${elapsed%60}s | 文档: ${totalDocs} 篇`);
  console.log(`   根节点: https://dcnzg92frbqd.feishu.cn/wiki/${ROOT_TOKEN}`);
  console.log('='.repeat(60));
}

main().catch(e => { console.error('💥', e.message); process.exit(1); });
