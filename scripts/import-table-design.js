// import-table-design.js — 导入 StarRocks 表设计文档到飞书知识库
const TOKEN = process.env.FEISHU_TOKEN || '';
const SPACE_ID = '7614535197651913687';
const RAW = 'https://raw.githubusercontent.com/StarRocks/starrocks/main/docs/zh/table_design';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function feishuPost(path, body) {
  const res = await fetch(`https://open.feishu.cn/open-apis${path}`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function createWikiNode(parentToken, title, objType = 'docx') {
  const data = await feishuPost(`/wiki/v2/spaces/${SPACE_ID}/nodes`, {
    obj_type: objType,
    parent_node_token: parentToken || '',
    node_type: 'origin',
    title,
  });
  if (data.code !== 0) { console.error(`  ❌ 创建失败 [${title}]: ${data.msg}`); return null; }
  return { token: data.data.node.node_token, docId: data.data.node.obj_token, url: data.data.node.url };
}

async function addBlocks(docId, blocks) {
  for (let i = 0; i < blocks.length; i += 30) {
    const batch = blocks.slice(i, i + 30);
    const data = await feishuPost(`/docx/v1/documents/${docId}/blocks/${docId}/children`, {
      children: batch, index: -1,
    });
    if (data.code !== 0) {
      console.error(`    ❌ 第 ${i / 30 + 1} 批: ${data.msg}`);
      return false;
    }
    if (i + 30 < blocks.length) await sleep(300);
  }
  return true;
}

async function fetchMd(filePath) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${RAW}/${filePath}`, {
        headers: { 'User-Agent': 'table-import' }, signal: AbortSignal.timeout(15000),
      });
      if (res.ok) return res.text();
      if (res.status === 404) return null;
    } catch (e) { if (i < 2) await sleep(1000); }
  }
  return null;
}

// --- Markdown → 结构化摘要块 ---
function mdToSummaryBlocks(md, title) {
  const content = md.replace(/^---\n[\s\S]*?\n---\n?/, '').trim();
  const lines = content.split('\n');
  const blocks = [];
  let textBuf = [], codeBuf = [], inCode = false;
  let sectionTag = ''; // 跟踪当前章节类型

  function flushText() {
    const text = textBuf.join('\n').trim();
    textBuf = [];
    if (!text) return;

    // 跳过纯导航/链接文本
    if (/^(上一篇|下一篇|编辑此页|文档是否有帮助)/.test(text)) return;
    if (/^\[.*\]\(.*\)$/.test(text.trim())) return; // 纯链接行

    blocks.push({
      block_type: 2, text: {
        elements: [{ text_run: { content: text.substring(0, 4000), text_element_style: {} } }],
        style: {},
      },
    });
  }

  function flushCode() {
    const code = codeBuf.join('\n').trim();
    codeBuf = [];
    if (!code) return;
    blocks.push({
      block_type: 14, code: {
        elements: [{ text_run: { content: code.substring(0, 4000), text_element_style: {} } }],
        style: { language: 30, wrap: true },
      },
    });
  }

  // 添加文档标题
  blocks.push({
    block_type: 3, heading1: {
      elements: [{ text_run: { content: title, text_element_style: { bold: true } } }],
      style: {},
    },
  });

  // 跳过 H1 标题行（# xxx）
  let skipH1 = true;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 代码块
    if (line.trim().startsWith('```')) {
      inCode ? flushCode() : flushText();
      inCode = !inCode;
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }

    // 跳过 frontmatter 内容
    if (line.startsWith('---') && i < 3) continue;

    // H1: 跳过（已有标题）
    if (line.startsWith('# ') && skipH1) { skipH1 = false; continue; }

    // H2: 章节标题 → 加标签
    if (line.startsWith('## ')) {
      flushText();
      const h2 = line.replace('## ', '').trim();
      // 映射章节标题到格式标签
      const tagMap = {
        '语法': '📝 语法', '用法': '📝 语法', 'Syntax': '📝 语法',
        '参数': '📋 参数说明', '参数说明': '📋 参数说明', 'Parameters': '📋 参数说明',
        '示例': '💻 示例', 'Examples': '💻 示例', '使用示例': '💻 示例',
        '注意事项': '⚠️ 注意事项', '限制': '⚠️ 限制', 'Notes': '⚠️ 注意事项', 'Limitations': '⚠️ 限制',
        '前提条件': '🔧 前提条件', 'Prerequisites': '🔧 前提条件',
        '原理': '🔬 原理', '背景': '📖 背景', '概述': '📖 概述',
        '适用场景': '🎯 适用场景', 'Use Cases': '🎯 适用场景',
        '返回值': '📤 返回值', 'Return Value': '📤 返回值',
      };
      const tagged = tagMap[h2] || `📌 ${h2}`;
      blocks.push({
        block_type: 4, heading2: {
          elements: [{ text_run: { content: tagged, text_element_style: { bold: true } } }],
          style: {},
        },
      });
      sectionTag = h2;
      continue;
    }

    // H3
    if (line.startsWith('### ')) {
      flushText();
      blocks.push({
        block_type: 5, heading3: {
          elements: [{ text_run: { content: '▸ ' + line.replace('### ', '').trim(), text_element_style: { bold: true } } }],
          style: {},
        },
      });
      continue;
    }

    // 提示框 :::note
    if (line.trim().match(/^:::(note|warning|tip|info|danger|caution)?/)) {
      flushText();
      textBuf.push('💡 ' + line.replace(/:::/g, '').replace(/note|warning|tip|info|danger|caution/gi, '').trim());
      continue;
    }

    // 只去除真正的 HTML 标签（不碰 SQL 占位符如 <table_name>）
    // 图片/链接 → 简化为纯文本
    const HTML_TAGS = /<\/?(table|thead|tbody|tfoot|tr|td|th|colgroup|col|caption|div|span|a|img|br|hr|p|h[1-6]|ul|ol|li|dl|dt|dd|pre|code|em|strong|b|i|u|s|sup|sub|blockquote|section|header|footer|nav|article|aside|main|figure|figcaption|details|summary|button|input|form|select|option|label|iframe|script|style|link|meta|head|body|html)(\s[^>]*)?\/?>/gi;

    const cleaned = line
      .replace(HTML_TAGS, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '[图：$1]')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

    textBuf.push(cleaned);
  }
  flushText();

  // 过滤掉内容过少的块（残留导航等）
  return blocks.filter(b => {
    if (b.block_type === 2 && b.text?.elements?.[0]?.text_run?.content) {
      return b.text.elements[0].text_run.content.length > 5;
    }
    return true;
  });
}

// --- 文档树定义 ---
const DOC_TREE = {
  name: '表设计与优化',
  children: [
    {
      name: '📖 表设计基础', type: 'folder',
      children: [
        { file: 'table_design.md', name: '表设计概述' },
        { file: 'StarRocks_table_design.md', name: 'StarRocks 表设计方法论' },
        { file: 'data_compression.md', name: '数据压缩' },
        { file: 'hybrid_table.md', name: '混合表 (Hybrid Table)' },
      ],
    },
    {
      name: '📊 表类型', type: 'folder',
      children: [
        { file: 'table_types/table_types.md', name: '表类型概览与选型' },
        { file: 'table_types/table_capabilities.md', name: '各表类型能力对比' },
        { file: 'table_types/duplicate_key_table.md', name: '明细表 (Duplicate Key)' },
        { file: 'table_types/aggregate_table.md', name: '聚合表 (Aggregate Key)' },
        { file: 'table_types/unique_key_table.md', name: '唯一表 (Unique Key)' },
        { file: 'table_types/primary_key_table.md', name: '主键表 (Primary Key)' },
      ],
    },
    {
      name: '📦 数据分布与分区', type: 'folder',
      children: [
        { file: 'data_distribution/Data_distribution.md', name: '数据分布原理（分区+分桶）' },
        { file: 'data_distribution/feature-support-data-distribution.md', name: '各表类型分布能力速查' },
        { file: 'data_distribution/dynamic_partitioning.md', name: '动态分区' },
        { file: 'data_distribution/list_partitioning.md', name: '列表分区' },
        { file: 'data_distribution/expression_partitioning.md', name: '表达式分区' },
        { file: 'data_distribution/Temporary_partition.md', name: '临时分区' },
      ],
    },
    {
      name: '🔍 索引', type: 'folder',
      children: [
        { file: 'indexes/indexes.md', name: '索引概览与选型' },
        { file: 'indexes/Prefix_index_sort_key.md', name: '前缀索引与排序键' },
        { file: 'indexes/Bitmap_index.md', name: 'Bitmap 索引' },
        { file: 'indexes/Bloomfilter_index.md', name: 'Bloomfilter 索引' },
        { file: 'indexes/Ngram_Bloom_Filter_Index.md', name: 'Ngram Bloom Filter 索引' },
        { file: 'indexes/inverted_index.md', name: '倒排索引' },
        { file: 'indexes/vector_index.md', name: '向量索引' },
      ],
    },
  ],
};

// --- 递归创建文档树 ---
async function buildTree(tree, parentToken) {
  let totalDocs = 0;

  for (const node of tree.children) {
    if (node.type === 'folder') {
      console.log(`\n📁 创建分类: ${node.name}`);
      const folder = await createWikiNode(parentToken, node.name);
      if (!folder) continue;
      await sleep(300);
      const count = await buildTree(node, folder.token);
      totalDocs += count;
    } else {
      console.log(`  📄 ${node.name}`);
      const md = await fetchMd(node.file);
      if (!md) { console.log(`    ⚠️ 无法读取 ${node.file}`); continue; }

      const blocks = mdToSummaryBlocks(md, node.name);
      console.log(`    📊 ${blocks.length} 块`);

      if (blocks.length === 0) { console.log(`    ⚠️ 无有效内容`); continue; }

      const doc = await createWikiNode(parentToken, node.name);
      if (!doc) continue;

      const ok = await addBlocks(doc.docId, blocks);
      if (ok) {
        totalDocs++;
        console.log(`    ✅ ${doc.url}`);
      }
      await sleep(500);
    }
  }
  return totalDocs;
}

async function main() {
  const startTime = Date.now();
  console.log('🚀 StarRocks 表设计文档 → 飞书知识库\n');

  // 创建根节点
  console.log('📝 创建根节点: 表设计与优化');
  const root = await createWikiNode('', '表设计与优化 v4.1');
  if (!root) { console.error('无法创建根节点'); return; }
  console.log(`   ✅ ${root.url}\n`);

  // 构建文档树
  const totalDocs = await buildTree(DOC_TREE, root.token);

  const elapsed = Math.round((Date.now() - startTime) / 1000);
  console.log('\n' + '='.repeat(60));
  console.log(`📊 导入完成！耗时 ${Math.floor(elapsed / 60)}m${elapsed % 60}s`);
  console.log(`   文档: ${totalDocs} 篇`);
  console.log(`   根节点: ${root.url}`);
  console.log('='.repeat(60));
}

main().catch(e => { console.error('💥', e.message); process.exit(1); });
