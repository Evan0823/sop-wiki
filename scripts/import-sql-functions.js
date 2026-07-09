// import-starrocks-v2.js — 简化版，逐函数处理，详细日志
const FEISHU_TOKEN = 't-g104747qHJHYJLDRXUGIGTTJMEA5QRZSESP7EZYT';
const SPACE_ID = '7614535197651913687';
const GITHUB_API = 'https://api.github.com/repos/StarRocks/starrocks/contents/docs/zh/sql-reference/sql-functions';
const RAW = 'https://raw.githubusercontent.com/StarRocks/starrocks/main/docs/zh/sql-reference/sql-functions';

const CATEGORY_NAMES = {
  'aggregate-functions': '聚合函数', 'array-functions': 'Array 函数',
  'binary-functions': 'Binary 函数', 'bit-functions': 'Bit 函数',
  'bitmap-functions': 'Bitmap 函数', 'condition-functions': '条件函数',
  'crytographic-functions': '加密函数', 'date-time-functions': '时间日期函数',
  'dict-functions': '字典函数', 'hash-functions': 'Hash 函数',
  'json-functions': 'JSON 函数', 'like-predicate-functions': '模糊/正则匹配函数',
  'map-functions': 'Map 函数', 'math-functions': '数学函数',
  'meta-functions': 'meta-functions', 'percentile-functions': '百分位函数',
  'scalar-functions': '标量函数', 'spatial-functions': '地理位置函数',
  'string-functions': '字符串函数', 'struct-functions': 'Struct 函数',
  'table-functions': '表函数', 'utility-functions': '工具函数',
  'variant-functions': 'Variant functions',
};

const SINGLE_PAGES = {
  'JAVA_UDF': 'Java UDF', 'Lambda_expression': 'Lambda 表达式',
  'Window_function': '窗口函数', 'hive_bitmap_udf': 'Hive Bitmap UDF',
  'Python_UDF': 'Python UDF', 'SQL_UDF': 'SQL UDF', 'cast': 'CAST',
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'sop-wiki', Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  return res.json();
}

async function fetchMd(relPath, retries = 2) {
  const url = `${RAW}/${relPath}`;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'sop-wiki' }, signal: AbortSignal.timeout(15000) });
      if (res.ok) return res.text();
      if (res.status === 429) { await sleep(2000); continue; }
      return null;
    } catch (e) {
      if (i < retries) { await sleep(1000); continue; }
      return null;
    }
  }
  return null;
}

async function feishuPost(path, body) {
  const res = await fetch(`https://open.feishu.cn/open-apis${path}`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Authorization': `Bearer ${FEISHU_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function createWikiDoc(parentToken, title) {
  const data = await feishuPost(`/wiki/v2/spaces/${SPACE_ID}/nodes`, {
    obj_type: 'docx', parent_node_token: parentToken || '',
    node_type: 'origin', title,
  });
  if (data.code !== 0) { console.error(`  ❌ 创建文档失败: ${data.msg}`); return null; }
  return { token: data.data.node.node_token, docId: data.data.node.obj_token, url: data.data.node.url };
}

async function addBlocks(docId, blocks) {
  // 分批添加，每次最多 30 个 block
  for (let i = 0; i < blocks.length; i += 30) {
    const batch = blocks.slice(i, i + 30);
    const data = await feishuPost(`/docx/v1/documents/${docId}/blocks/${docId}/children`, {
      children: batch, index: -1,
    });
    if (data.code !== 0) { console.error(`  ❌ 添加块失败: ${data.msg}`); return false; }
    if (i + 30 < blocks.length) await sleep(300);
  }
  return true;
}

function parseMd(md) {
  const sections = {};
  // 去掉 frontmatter
  const content = md.replace(/^---\n[\s\S]*?\n---\n?/, '').trim();

  // 提取 description
  const descMatch = md.match(/description:\s*"([^"]+)"/);
  const desc = descMatch ? descMatch[1] : '';

  // 按 ## 标题拆分
  const parts = content.split(/^## /m);
  let intro = '';
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (i === 0) { intro = part; continue; }
    const newline = part.indexOf('\n');
    const title = newline >= 0 ? part.substring(0, newline).trim() : part.trim();
    const body = newline >= 0 ? part.substring(newline + 1).trim() : '';
    sections[title] = body;
  }

  return { desc, intro, sections };
}

function makeBlocks(fnName, desc, intro, sections) {
  const blocks = [];

  // H2 函数名
  blocks.push({ block_type: 4, heading2: { elements: [{ text_run: { content: fnName, text_element_style: { bold: true } } }] } });

  // 描述
  const description = desc || intro.replace(/\n/g, ' ').substring(0, 500);
  if (description && description.length > 3) {
    blocks.push({ block_type: 2, text: { elements: [{ text_run: { content: description, text_element_style: {} } }] } });
  }

  // 各部分
  const sectionOrder = [
    { keys: ['语法', 'Syntax'], label: '语法', isCode: true },
    { keys: ['参数说明', 'Parameters'], label: '参数' },
    { keys: ['返回值说明', 'Return Value', '返回值'], label: '返回值' },
    { keys: ['示例', 'Examples'], label: '示例', isCode: true },
    { keys: ['注意事项', 'Notes'], label: '注意事项' },
  ];

  for (const { keys, label, isCode } of sectionOrder) {
    let content = '';
    for (const k of keys) {
      if (sections[k]) { content = sections[k]; break; }
    }
    if (!content) continue;

    blocks.push({ block_type: 5, heading3: { elements: [{ text_run: { content: label, text_element_style: { bold: true } } }] } });

    if (isCode) {
      // 提取代码块内容
      const codeMatch = content.match(/```[\s\S]*?\n([\s\S]*?)```/);
      const text = codeMatch ? codeMatch[1].trim() : content.replace(/```/g, '').trim();
      blocks.push({ block_type: 14, code: { elements: [{ text_run: { content: text.substring(0, 3000), text_element_style: {} } }], style: { language: 30 } } });
    } else {
      // 去掉 markdown 标记，保留纯文本
      const clean = content.replace(/[*_`#]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      blocks.push({ block_type: 2, text: { elements: [{ text_run: { content: clean.substring(0, 1500), text_element_style: {} } }] } });
    }
  }

  // 分隔线（暂时去掉，飞书 API divider 有兼容问题）
  // blocks.push({ block_type: 16, divider: {} });

  return blocks;
}

async function processCategory(dirName, parentToken) {
  const catName = CATEGORY_NAMES[dirName] || dirName;
  console.log(`\n📁 [${catName}]`);

  // 获取文件列表
  let files;
  try {
    files = await fetchJson(`${GITHUB_API}/${dirName}`);
    if (!Array.isArray(files)) { console.log('  ⚠️ 无法读取文件列表'); return { count: 0 }; }
  } catch (e) { console.log(`  ❌ ${e.message}`); return { count: 0 }; }

  const mdFiles = files.filter(f => f.type === 'file' && f.name.endsWith('.md'));
  console.log(`  ${mdFiles.length} 个函数文件`);

  // 创建分类文档
  const doc = await createWikiDoc(parentToken, `${catName} (${mdFiles.length}个)`);
  if (!doc) return { count: 0 };

  // 逐个处理函数
  const allBlocks = [];
  let success = 0;

  for (let i = 0; i < mdFiles.length; i++) {
    const fnName = mdFiles[i].name.replace('.md', '');
    const relPath = `${dirName}/${mdFiles[i].name}`;

    try {
      const md = await fetchMd(relPath);
      if (!md) { console.log(`    ⚠️ ${fnName} 读取失败`); continue; }

      const { desc, intro, sections } = parseMd(md);
      const blocks = makeBlocks(fnName, desc, intro, sections);
      allBlocks.push(...blocks);
      success++;
    } catch (e) {
      console.log(`    ⚠️ ${fnName} 解析失败: ${e.message}`);
    }

    // 进度
    if ((i + 1) % 10 === 0 || i === mdFiles.length - 1) {
      console.log(`    📊 ${i + 1}/${mdFiles.length} (${success} 成功)`);
    }

    await sleep(100);
  }

  // 写入飞书
  if (allBlocks.length > 0) {
    console.log(`  📝 写入 ${allBlocks.length} 个块...`);
    await addBlocks(doc.docId, allBlocks);
    console.log(`  ✅ ${doc.url}`);
  }

  return { count: success, url: doc.url };
}

async function main() {
  const startTime = Date.now();
  console.log('🚀 StarRocks SQL 函数 → 飞书知识库');
  console.log(`   空间: ${SPACE_ID}`);
  console.log(`   数据: StarRocks v4.1 (GitHub)\n`);

  // 1. 获取所有分类
  console.log('📂 获取目录结构...');
  const all = await fetchJson(GITHUB_API);
  if (!Array.isArray(all)) { console.error('无法获取目录'); return; }

  const dirs = all.filter(f => f.type === 'dir');
  const singleFiles = all.filter(f => f.type === 'file' && f.name.endsWith('.md') && f.name !== 'README.md');
  console.log(`   ${dirs.length} 个分类目录 + ${singleFiles.length} 个单页\n`);

  // 2. 创建父节点
  console.log('📝 创建根节点...');
  const root = await createWikiDoc('', `SQL 函数参考 v4.1 (${new Date().toISOString().split('T')[0]})`);
  if (!root) { console.error('无法创建根节点'); return; }
  console.log(`   ✅ ${root.url}\n`);

  // 3. 处理分类
  let totalDocs = 0, totalFuncs = 0;
  for (const dir of dirs) {
    const r = await processCategory(dir.name, root.token);
    totalDocs++;
    totalFuncs += r.count;
    await sleep(500);
  }

  // 4. 处理单页
  console.log('\n📄 单页文档...');
  for (const f of singleFiles) {
    const key = f.name.replace('.md', '');
    const name = SINGLE_PAGES[key] || key;
    console.log(`   📥 ${name}`);

    try {
      const md = await fetchMd(f.name);
      if (!md) { console.log(`     ⚠️ 读取失败`); continue; }

      const { desc, intro, sections } = parseMd(md);
      const blocks = makeBlocks(name, desc, intro, sections);
      const doc = await createWikiDoc(root.token, name);
      if (doc) {
        await addBlocks(doc.docId, blocks);
        totalDocs++; totalFuncs++;
        console.log(`   ✅ ${doc.url}`);
      }
    } catch (e) { console.log(`   ❌ ${e.message}`); }
    await sleep(300);
  }

  // 5. 汇总
  const elapsed = Math.round((Date.now() - startTime) / 1000);
  console.log('\n' + '='.repeat(60));
  console.log(`📊 导入完成！耗时 ${Math.floor(elapsed / 60)}m${elapsed % 60}s`);
  console.log(`   文档: ${totalDocs} 篇`);
  console.log(`   函数: ${totalFuncs} 个`);
  console.log(`   根节点: ${root.url}`);
  console.log('='.repeat(60));
}

main().catch(e => { console.error('💥 致命错误:', e.message); process.exit(1); });
