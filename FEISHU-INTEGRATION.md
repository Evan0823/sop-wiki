# Claude Code + 飞书集成

## 配置

**凭证**：`~/.bashrc` 中 `export LARK_APP_ID` / `LARK_APP_SECRET`，同时设 `FEISHU_APP_ID` 别名。
新终端需 `source ~/.bashrc`。

## 当前能力

| 能力 | 方式 | 位置 |
|------|------|------|
| 飞书 API Token 获取 | Bash 脚本 / Node fetch | `sop-wiki/scripts/` |
| 多维表格数据读写 | API 直调 (bitable) | `sop-wiki/scripts/dump-feishu.js` |
| Wiki/文档读取 | API (wiki/docx) | `sop-wiki/scripts/dump-feishu.js` |
| 个人记账看板 | HTML + 本地JSON | `docs/dashboard.html` |
| 飞书全功能 MCP (28工具) | MCP Server | `mcp-tools/feishu-enterprise-mcp/` |

## 多维表格（记账）

- App Token: `Xs4Lbexixa61h2sfmvDcoFX2nuc`
- 基础数据表: `tblU4g7xCo4mfADw` (672条)
- 汇总数据表: `tbl4dsl3qyT2LsR5` (6条)
- 数据导出: `node sop-wiki/scripts/dump-feishu.js` 生成 `data/feishu-raw.json`

## 脚本清单

| 脚本 | 用途 | 依赖 |
|------|------|------|
| `sop-wiki/scripts/dump-feishu.js` | 导出全量多维表格数据为 JSON | `LARK_APP_ID/SECRET` |
| `sop-wiki/scripts/import-sql-functions.js` | 批量导入 StarRocks 函数文档到飞书 | `LARK_APP_ID/SECRET` |
| `sop-wiki/scripts/import-sql-refs.js` | 批量导入 SQL 参考文档 | `LARK_APP_ID/SECRET` |
| `sop-wiki/scripts/import-table-design.js` | 批量导入表设计文档 | `LARK_APP_ID/SECRET` |
| `sop-wiki/scripts/add-crosslinks.js` | 飞书文档间自动建超链接 | `LARK_APP_ID/SECRET` |

## MCP 集成

`mcp-tools/feishu-enterprise-mcp/` 已安装，28 个工具覆盖文档/消息/日历/多维表格/Wiki。

配置 (`~/.claude/.mcp.json`)：
```json
{
  "mcpServers": {
    "feishu": {
      "command": "node",
      "args": ["d:/DMP/ClaudeCode/mcp-tools/feishu-enterprise-mcp/index.js"],
      "env": {
        "FEISHU_APP_ID": "cli_xxx",
        "FEISHU_APP_SECRET": "xxx"
      }
    }
  }
}
```

## 常见问题

**Q: 报 "LARK_APP_ID 未设置"**
`source ~/.bashrc` 或 `cat ~/.bashrc` 确认变量已配。

**Q: API 返回 "Invalid access token"**
Token 过期，脚本内置自动获取/刷新，检查 App ID/Secret 是否变更。

**Q: 个人页面 API 读不到**
飞书 App 需要被添加到目标文档的协作者中，或者使用 user_access_token。
