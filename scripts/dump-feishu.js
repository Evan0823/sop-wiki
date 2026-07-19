// dump-feishu.js — 导出飞书多维表格全量数据为 JSON
const APP_TOKEN = 'Xs4Lbexixa61h2sfmvDcoFX2nuc';

async function api(path) {
  const t = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: process.env.LARK_APP_ID, app_secret: process.env.LARK_APP_SECRET })
  });
  const token = (await t.json()).tenant_access_token;
  return (await fetch('https://open.feishu.cn/open-apis' + path, {
    headers: { 'Authorization': 'Bearer ' + token }
  })).json();
}

async function dumpAll(tableId) {
  const all = [];
  let pageToken = null;
  do {
    const url = '/bitable/v1/apps/' + APP_TOKEN + '/tables/' + tableId + '/records?page_size=100' + (pageToken ? '&page_token=' + pageToken : '');
    const r = await api(url);
    for (const rec of (r.data?.items || [])) all.push(rec.fields);
    pageToken = r.data?.has_more ? r.data.page_token : null;
    console.log('  已拉取: ' + all.length + ' 条');
  } while (pageToken);
  return all;
}

async function main() {
  const fs = require('fs');

  // 基础数据表
  console.log('拉取基础数据表...');
  const raw = await dumpAll('tblU4g7xCo4mfADw');
  fs.writeFileSync('d:/DMP/ClaudeCode/data/feishu-raw.json', JSON.stringify(raw, null, 2), 'utf-8');
  console.log('基础数据: ' + raw.length + ' 条');

  // 汇总数据表
  console.log('拉取汇总数据表...');
  const summary = await dumpAll('tbl4dsl3qyT2LsR5');
  fs.writeFileSync('d:/DMP/ClaudeCode/data/feishu-summary.json', JSON.stringify(summary, null, 2), 'utf-8');
  console.log('汇总数据: ' + summary.length + ' 条');

  console.log('\n完成!');
}
main().catch(e => console.error(e.message));
