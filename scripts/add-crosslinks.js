// add-crosslinks.js — 将表设计文档中的文本引用替换为飞书超链接
const SPACE_ID = '7614535197651913687';
const ROOT = 'Ix0XwQvUhiVyAFkskNIcG8ornad';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  // 获取 token
  const tokenRes = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: process.env.LARK_APP_ID, app_secret: process.env.LARK_APP_SECRET }),
  }).then(r => r.json());
  const TOKEN = tokenRes.tenant_access_token;

  const H = async (url, opts) => {
    try {
      const o = { headers: { 'Authorization': `Bearer ${TOKEN}` }, ...opts };
      if (o.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
      const res = await fetch(url, { ...o, signal: AbortSignal.timeout(15000) });
      const text = await res.text();
      return text ? JSON.parse(text) : { code: -1, msg: 'empty response' };
    } catch (e) {
      return { code: -1, msg: e.message };
    }
  };

  // 1. 收集所有文档标题→URL 映射
  console.log('📋 收集文档映射...');
  const docMap = {};
  const folders = await H(`https://open.feishu.cn/open-apis/wiki/v2/spaces/${SPACE_ID}/nodes?parent_node_token=${ROOT}&page_size=50`);
  if (!folders.data?.items) { console.error('获取文件夹失败'); return; }
  for (const f of folders.data.items) {
    const docs = await H(`https://open.feishu.cn/open-apis/wiki/v2/spaces/${SPACE_ID}/nodes?parent_node_token=${f.node_token}&page_size=50`);
    if (docs.code !== 0 || !docs.data?.items) continue;
    for (const d of docs.data.items) {
      docMap[d.title] = { url: d.url, docId: d.obj_token };
    }
    await sleep(100);
  }
  console.log(`   ${Object.keys(docMap).length} 个文档\n`);

  // 2. 定义引用模式：在哪些文档的哪些文本中查找
  // (源文档标题 → 可能引用的其他文档标题)
  const REF_PAIRS = [
    // SQL 语句引用
    { inDocs: ['CREATE TABLE'], ref: ['表设计概述','StarRocks 表设计方法论','数据分布原理（分区+分桶）','各表类型能力对比','明细表 (Duplicate Key)','聚合表 (Aggregate Key)','唯一表 (Unique Key)','主键表 (Primary Key)','表类型概览与选型','混合表 (Hybrid Table)'] },
    { inDocs: ['ALTER TABLE'], ref: ['数据分布原理（分区+分桶）','动态分区','临时分区','表达式分区','列表分区'] },
    { inDocs: ['INSERT'], ref: ['数据导入总览'] },
    { inDocs: ['UPDATE','DELETE'], ref: ['主键表 (Primary Key)','主键表数据导入'] },
    { inDocs: ['SHOW CREATE TABLE','SHOW PARTITIONS','DESCRIBE'], ref: ['表设计概述'] },
    { inDocs: ['CREATE INDEX','DROP INDEX','SHOW ALTER TABLE'], ref: ['Bitmap 索引','Bloomfilter 索引','倒排索引','向量索引','前缀索引与排序键','索引概览与选型','Ngram Bloom Filter 索引'] },

    // 表设计文档内部交叉引用
    { inDocs: ['数据分布原理（分区+分桶）'], ref: ['表达式分区','列表分区','动态分区','临时分区','前缀索引与排序键','各表类型分布能力速查'] },
    { inDocs: ['各表类型能力对比','表类型概览与选型'], ref: ['明细表 (Duplicate Key)','聚合表 (Aggregate Key)','唯一表 (Unique Key)','主键表 (Primary Key)','混合表 (Hybrid Table)'] },
    { inDocs: ['索引概览与选型'], ref: ['Bitmap 索引','Bloomfilter 索引','倒排索引','向量索引','前缀索引与排序键','Ngram Bloom Filter 索引'] },
    { inDocs: ['动态分区','列表分区'], ref: ['数据分布原理（分区+分桶）','表达式分区'] },
    { inDocs: ['临时分区'], ref: ['ALTER TABLE','数据分布原理（分区+分桶）'] },
    { inDocs: ['数据压缩','Bloomfilter 索引','Ngram Bloom Filter 索引'], ref: ['数据分布原理（分区+分桶）','索引概览与选型'] },
  ];

  let totalLinks = 0;

  for (const pair of REF_PAIRS) {
    for (const refTitle of pair.ref) {
      const refUrl = docMap[refTitle]?.url;
      if (!refUrl) continue;

      for (const docTitle of pair.inDocs) {
        const doc = docMap[docTitle];
        if (!doc) continue;

        // 获取文档的所有 text blocks
        const blocks = await H(`https://open.feishu.cn/open-apis/docx/v1/documents/${doc.docId}/blocks?page_size=200`);
        if (blocks.code !== 0 || !blocks.data?.items) continue;

        let linked = 0;
        for (const block of blocks.data.items) {
          if (block.block_type !== 2 && block.block_type !== 4 && block.block_type !== 5) continue;
          const key = block.block_type === 2 ? 'text' : block.block_type === 4 ? 'heading2' : 'heading3';
          const elements = block[key]?.elements;
          if (!elements || elements.length === 0) continue;

          // 检查文本中是否包含引用文档标题
          const content = elements.map(e => e.text_run?.content || '').join('');
          if (!content.includes(refTitle)) continue;

          // 构建新的 elements（带链接）
          const newElements = [];
          for (const el of elements) {
            const txt = el.text_run?.content || '';
            if (!txt.includes(refTitle)) {
              newElements.push(el);
              continue;
            }

            // 分割文本：在引用前后插入链接
            const parts = txt.split(refTitle);
            for (let i = 0; i < parts.length; i++) {
              if (parts[i]) {
                newElements.push({ text_run: { content: parts[i], text_element_style: {} } });
              }
              if (i < parts.length - 1) {
                // 插入带链接的文本
                newElements.push({
                  text_run: {
                    content: refTitle,
                    text_element_style: { link: { url: refUrl } },
                  },
                });
              }
            }
          }

          // 更新 block
          const updateBody = {};
          if (block.block_type === 2) updateBody.update_text_elements = { elements: newElements };
          else if (block.block_type === 4) updateBody.update_heading2_elements = { elements: newElements };
          else if (block.block_type === 5) updateBody.update_heading3_elements = { elements: newElements };
          else continue;

          await H(`https://open.feishu.cn/open-apis/docx/v1/documents/${doc.docId}/blocks/${block.block_id}`, {
            method: 'PATCH', signal: AbortSignal.timeout(10000), body: updateBody,
          });
          linked++;
        }

        if (linked > 0) {
          console.log(`  🔗 ${docTitle.padEnd(30)} → ${refTitle} (${linked} 处)`);
          totalLinks += linked;
        }
        await sleep(150);
      }
    }
  }

  console.log(`\n✅ 完成！共添加 ${totalLinks} 个交叉引用链接`);
}

main().catch(e => { console.error('💥', e.message); process.exit(1); });
