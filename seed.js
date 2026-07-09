// seed.js — 种子数据：3 个用户 + 5 个分类 + 20 篇 SOP
const bcrypt = require('bcryptjs');
const db = require('./db');

async function seed() {
  console.log('🌱 开始注入种子数据...\n');

  // 初始化数据库
  await db.initDb();

  // 删除旧数据（按依赖顺序）
  const d = db.getDb();
  d.run('DELETE FROM documents');
  d.run('DELETE FROM categories');
  d.run('DELETE FROM users');

  // --- 创建用户 ---
  const adminHash = await bcrypt.hash('admin123', 10);
  const editorHash = await bcrypt.hash('editor123', 10);
  const viewerHash = await bcrypt.hash('viewer123', 10);

  db.createUser('admin', adminHash, 'admin');
  db.createUser('zhangsan', editorHash, 'editor');
  db.createUser('lisi', viewerHash, 'viewer');
  console.log('✅ 已创建 3 个用户: admin(管理员) / zhangsan(编辑者) / lisi(观察者)');

  // --- 创建分类 ---
  const catIT = db.createCategory('IT 运维', 'it-ops', '服务器管理、故障排查、监控告警等运维标准');
  const catHR = db.createCategory('人力资源', 'hr', '招聘、入职、考勤、培训等人事制度');
  const catSEC = db.createCategory('信息安全', 'security', '密码策略、访问控制、安全审计规范');
  const catDEV = db.createCategory('开发规范', 'dev', '代码规范、发布流程、代码审查标准');
  const catADMIN = db.createCategory('行政管理', 'admin', '办公用品、会议室、差旅报销等行政制度');
  console.log('✅ 已创建 5 个分类');

  // --- 创建 20 篇 SOP ---
  const sopData = [
    // === IT 运维 (4篇) ===
    {
      title: '服务器上线标准流程',
      slug: 'server-provisioning',
      content: `# 服务器上线标准流程

## 目的
确保所有生产服务器按照统一标准完成初始化，降低配置漂移风险。

## 适用范围
所有接入生产环境的 Linux 服务器（CentOS 7+/Ubuntu 20.04+）。

## 操作步骤

### 1. 硬件检查
- [ ] 核对 CPU、内存、磁盘规格是否与采购单一致
- [ ] 检查 RAID 状态（如有）
- [ ] 记录硬件序列号和资产编号

### 2. 系统安装
\`\`\`bash
# 基础包安装
apt update && apt install -y vim curl htop iotop net-tools

# 配置时区
timedatectl set-timezone Asia/Shanghai
\`\`\`

### 3. 安全加固
| 项目 | 操作 | 说明 |
|------|------|------|
| SSH 端口 | 改为 2222 | 减少暴力破解 |
| root 登录 | 禁止 | 使用普通用户 + sudo |
| 防火墙 | 仅开放必要端口 | ufw / iptables |
| 密钥认证 | 启用 | 禁用密码登录 |

### 4. 监控接入
- 安装 node_exporter
- 接入 Prometheus + Grafana
- 配置告警规则（CPU > 90%、磁盘 > 85%、内存 > 95%）

### 5. 验证清单
- [ ] 系统时间同步正常
- [ ] DNS 解析正常
- [ ] 内部 yum/apt 源可用
- [ ] 监控数据正常上报
- [ ] 堡垒机可正常登录

## 负责人
- 运维工程师执行，运维主管审批
`,
      categoryId: catIT.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '数据库备份与恢复 SOP',
      slug: 'db-backup-restore',
      content: `# 数据库备份与恢复 SOP

## 目的
确保核心业务数据可恢复，满足 RPO ≤ 1 小时、RTO ≤ 4 小时的要求。

## 备份策略

| 数据库 | 备份类型 | 频率 | 保留天数 |
|--------|---------|------|---------|
| MySQL 主库 | 全量 + binlog | 每日 02:00 | 30 天 |
| MySQL 从库 | 全量 | 每日 04:00 | 7 天 |
| Redis | RDB | 每小时 | 3 天 |
| PostgreSQL | pg_dump | 每日 03:00 | 30 天 |

## 备份操作

### MySQL 全量备份
\`\`\`bash
mysqldump -u backup_user -p \\
  --single-transaction \\
  --routines --triggers \\
  --all-databases | gzip > /backup/mysql/full_$(date +%Y%m%d).sql.gz
\`\`\`

### MySQL 增量备份（binlog）
\`\`\`bash
# 在 my.cnf 中确保开启
log_bin = /var/log/mysql/mysql-bin.log
expire_logs_days = 30
\`\`\`

## 恢复流程

### 1. 全量恢复
\`\`\`bash
gunzip < /backup/mysql/full_20260101.sql.gz | mysql -u root -p
\`\`\`

### 2. 增量恢复（恢复到指定时间点）
\`\`\`bash
mysqlbinlog --stop-datetime="2026-01-01 14:30:00" \\
  /var/log/mysql/mysql-bin.000001 | mysql -u root -p
\`\`\`

## ⚠️ 注意事项
1. **每次备份后必须验证**：随机抽取 3 张表做 \`SELECT COUNT(*)\` 校验
2. 备份文件须同步至异地存储
3. **每季度执行一次恢复演练**，记录演练时间和结果
4. 备份失败告警须立即响应（15 分钟内）

## 恢复演练记录模板
| 日期 | 演练人 | 数据库 | 恢复时间 | 结果 | 备注 |
|------|--------|--------|---------|------|------|
|      |        |        |         |      |      |
`,
      categoryId: catIT.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '监控告警响应手册',
      slug: 'monitoring-alert-response',
      content: `# 监控告警响应手册

## 告警等级定义

| 等级 | 名称 | 响应时间 | 通知方式 | 示例 |
|------|------|---------|---------|------|
| P0 | 紧急 | 5 分钟 | 电话 + 短信 + 企微 | 核心服务不可用、数据库宕机 |
| P1 | 严重 | 15 分钟 | 短信 + 企微 | 部分功能异常、响应超时 |
| P2 | 警告 | 30 分钟 | 企微 | CPU/内存使用率高 |
| P3 | 提示 | 2 小时 | 邮件 | 磁盘使用率趋势上升 |

## P0 告警处理流程图
\`\`\`
告警触发 → 值班人员确认（5min内）
              ↓
         影响评估（影响范围？是否涉及资损？）
              ↓
         升级通知（技术负责人 + 业务方）
              ↓
         止损操作（切流 / 回滚 / 扩容）
              ↓
         根因定位 → 修复 → 验证 → 复盘
\`\`\`

## 常用止损操作

### 服务重启
\`\`\`bash
systemctl restart app-service
\`\`\`

### 快速回滚（K8s 环境）
\`\`\`bash
kubectl rollout undo deployment/app-deployment -n production
\`\`\`

### 流量切换（Nginx）
\`\`\`nginx
# 将流量切到备用节点
upstream backend {
    server backup-node:8080 weight=100;
    server primary-node:8080 weight=0;  # 摘除故障节点
}
\`\`\`

## 告警值班表
- 每周轮换，周五 18:00 交接
- 值班期间禁止饮酒
- 手机 24 小时开机

## 复盘要求
- P0/P1 告警**必须**在 48 小时内完成复盘
- 输出《事故报告》包括：时间线、根因、影响、改进措施
`,
      categoryId: catIT.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: 'SSL 证书更新流程',
      slug: 'ssl-certificate-renewal',
      content: `# SSL 证书更新流程

## 证书清单

| 域名 | 颁发机构 | 到期时间 | 负责人 |
|------|---------|---------|--------|
| *.example.com | Let's Encrypt | 自动续期 | 运维 |
| api.example.com | DigiCert | 每年 3 月 | 运维 |
| admin.example.com | Let's Encrypt | 自动续期 | 运维 |

## Let's Encrypt 自动续期

### Certbot 安装
\`\`\`bash
apt install certbot python3-certbot-nginx
\`\`\`

### 申请证书
\`\`\`bash
certbot --nginx -d example.com -d www.example.com
\`\`\`

### 自动续期 Crontab
\`\`\`
0 3 * * * certbot renew --quiet --post-hook "nginx -s reload"
\`\`\`

## 手动更新（商业证书）

1. 提前 30 天检查到期时间
2. 向 CA 提交 CSR
3. 下载证书文件（.crt + .ca-bundle）
4. 上传至服务器 \`/etc/ssl/certs/\`
5. 更新 Nginx 配置并重载
\`\`\`bash
nginx -t && nginx -s reload
\`\`\`
6. 验证：浏览器访问确认证书有效期

## ⚠️ 注意事项
- **证书过期 = 业务中断**，务必设置多重提醒
- 更新后验证所有子域名
- 旧证书私钥及时销毁
`,
      categoryId: catIT.lastInsertRowid, authorId: 1, status: 'published'
    },

    // === 人力资源 (4篇) ===
    {
      title: '新员工入职流程',
      slug: 'employee-onboarding',
      content: `# 新员工入职流程

## 入职前准备（入职日前 5 个工作日）

### HR 负责
- [ ] 发出 Offer 并确认入职时间
- [ ] 收集入职材料（身份证、学历证书、离职证明扫描件）
- [ ] 创建员工档案

### IT 负责
- [ ] 创建域账号和邮箱
- [ ] 分配笔记本电脑并安装标准软件
- [ ] 开通必要的系统权限（GitLab、Jira、企业微信等）

### 行政负责
- [ ] 准备工位、门禁卡
- [ ] 准备入职礼包（工牌、文具、公司手册）

## 入职当天流程

| 时间 | 事项 | 负责人 |
|------|------|--------|
| 09:00-09:30 | 签署劳动合同、保密协议 | HR |
| 09:30-10:00 | 公司介绍与企业文化 | HR |
| 10:00-10:30 | IT 设备交接与账号测试 | IT |
| 10:30-11:30 | 部门介绍与团队认识 | 直属主管 |
| 11:30-12:00 | 办公环境熟悉 | 行政 |
| 14:00-15:00 | 业务培训（产品概述） | 导师 |
| 15:00-17:00 | 开发环境搭建 | 新员工 + 导师 |

## 入职后跟进

### 第 1 周
- 导师每日 1:1 沟通
- 完成新员工培训课程

### 第 1 个月
- 试用期目标设定（SMART 原则）
- 月度复盘会议

### 第 3 个月（转正评估）
- 导师评估报告
- 主管面谈
- HR 综合评审

## 相关表单
- 《入职登记表》
- 《保密协议》
- 《试用期目标书》
`,
      categoryId: catHR.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '员工离职流程',
      slug: 'employee-offboarding',
      content: `# 员工离职流程

## ⚠️ 安全原则
**所有离职操作必须在员工正式离职日前完成，严禁拖延。**

## 流程步骤

### 1. 收到离职通知（HR）
- 确认最后工作日
- 发出离职确认邮件
- 通知直属主管和 IT

### 2. 权限回收清单（IT）

\`\`\`
□ 域账号禁用（离职日 18:00）
□ 邮箱保留 30 天后删除（设置自动回复）
□ GitLab 账号吊销
□ Jira/Confluence 账号吊销
□ 企业微信/钉钉 移除
□ VPN 账号吊销
□ 数据库账号清理
□ 服务器 SSH Key 清理
□ 各业务系统账号逐一确认
\`\`\`

### 3. 资产回收（行政 + IT）
- [ ] 笔记本电脑（IT 检查后格式化）
- [ ] 显示器、键鼠
- [ ] 门禁卡、工牌
- [ ] 公司手机/SIM 卡

### 4. 离职面谈（主管 + HR）
- 了解离职原因
- 收集对团队/公司的反馈
- 确认是否有竞业限制条款

### 5. 离职交接（主管）
- [ ] 代码/文档交接确认
- [ ] 客户/项目交接确认
- [ ] 知识转移会议

### 6. 薪资结算（HR + 财务）
- 结算剩余年假
- 最后薪资核算
- 开具离职证明

## 时间线
| 事件 | 时间点 |
|------|--------|
| 离职通知 | 提前 30 天 |
| 权限回收 | 离职日 18:00 |
| 薪资结算 | 离职后 5 个工作日内 |
`,
      categoryId: catHR.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '考勤与请假制度',
      slug: 'attendance-leave-policy',
      content: `# 考勤与请假制度

## 工作时间
- **标准工时**：09:00 - 18:00（含 1 小时午餐）
- **弹性范围**：08:00-10:00 到岗，对应 17:00-19:00 离岗
- **午休时间**：12:00 - 13:00

## 考勤方式
- 使用企业微信打卡（GPS + WiFi 双重验证）
- 外勤人员在出差地点打卡
- 忘记打卡须在 **24 小时内** 提交补卡申请

## 请假类型

| 类型 | 年天数 | 最小单位 | 审批人 |
|------|--------|---------|--------|
| 年假 | 5-15 天（按工龄） | 0.5 天 | 主管 |
| 病假 | 12 天（带薪） | 0.5 天 | 主管 |
| 事假 | 无限制（无薪） | 0.5 天 | 主管 |
| 婚假 | 3 天 | 1 天 | HR |
| 产假 | 98 天 | — | HR |
| 丧假 | 1-3 天 | 1 天 | 主管 |

## 请假流程
1. 提前在企业微信提交请假申请
2. 紧急情况可电话先报备，事后 24h 内补流程
3. 连续请假 ≥ 3 天需提前 1 周申请

## 迟到/早退
- 每月累计 ≤ 3 次（每次 < 30 分钟）：提醒
- 每月累计 > 3 次或单次 > 30 分钟：按事假扣除薪资

## 加班
- 加班须提前申请并获得主管审批
- 加班可调休，有效期 3 个月
- 法定节假日加班按国家规定 3 倍薪资
`,
      categoryId: catHR.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '绩效考核流程',
      slug: 'performance-review',
      content: `# 绩效考核流程

## 考核周期
- **季度考核**：每年 Q1/Q2/Q3
- **年度考核**：每年 12 月
- **试用期考核**：入职第 3 个月

## 考核维度

| 维度 | 权重 | 说明 |
|------|------|------|
| 目标达成 | 40% | OKR/KPI 完成度 |
| 专业能力 | 25% | 技术成长、问题解决 |
| 团队协作 | 20% | 沟通、协作、知识分享 |
| 价值观 | 15% | 符合公司文化价值观 |

## 评分标准

| 等级 | 分数 | 分布比例 |
|------|------|---------|
| S — 卓越 | 95-100 | ≤ 10% |
| A — 优秀 | 85-94 | ≤ 20% |
| B — 良好 | 70-84 | ~50% |
| C — 待改进 | 60-69 | ~15% |
| D — 不合格 | < 60 | 末位 |

## 流程

\`\`\`
自我评估 → 主管评估 → 校准会议 → 面谈沟通 → 结果确认
\`\`\`

### 1. 自我评估（第 1 周）
- 回顾本周期目标达成情况
- 列举关键成果与亮点
- 分析不足与改进方向

### 2. 主管评估（第 2 周）
- 结合数据与事实评分
- 收集 360° 反馈

### 3. 校准会议（第 3 周）
- 跨团队对齐评分标准
- 避免过松/过严

### 4. 面谈沟通（第 4 周）
- 当面沟通结果
- 制定下期目标

## 结果应用
- **薪酬调整**：基于年度考核结果
- **晋升资格**：连续 2 次 A 以上
- **培训发展**：针对短板安排培训
`,
      categoryId: catHR.lastInsertRowid, authorId: 1, status: 'published'
    },

    // === 信息安全 (4篇) ===
    {
      title: '密码管理策略',
      slug: 'password-policy',
      content: `# 密码管理策略

## 适用范围
所有公司系统账号，包括但不限于：邮箱、VPN、GitLab、数据库、服务器、业务后台。

## 密码强度要求

| 要求 | 说明 |
|------|------|
| 最小长度 | 12 位 |
| 字符类型 | 大写 + 小写 + 数字 + 特殊字符（至少 3 种） |
| 禁止内容 | 用户名、生日、手机号、公司名、常见单词 |
| 有效期 | 90 天强制更换 |
| 历史限制 | 不能与最近 5 次密码重复 |

## 密码管理工具

### 团队密码管理器：1Password / Bitwarden
- **所有共享密码必须通过密码管理器分享，禁止通过微信/邮件明文传输**
- 每个员工拥有独立账号
- 离职时统一回收

### 数据库密码示例
\`\`\`bash
# 生成强随机密码
openssl rand -base64 24
\`\`\`

## 禁止事项
- ❌ 浏览器保存密码（生产环境账号）
- ❌ 多系统共用同一密码
- ❌ 将密码写在便签纸上
- ❌ 在代码中硬编码密码
- ❌ 将 \`.env\` 文件提交到 Git

## 服务器 SSH 密钥管理
\`\`\`bash
# 生成 ED25519 密钥对（推荐）
ssh-keygen -t ed25519 -C "your_email@example.com"

# 添加到服务器
ssh-copy-id -i ~/.ssh/id_ed25519.pub user@server
\`\`\`

## 应急流程
1. 发现密码泄露 → 立即修改密码
2. 通知安全负责人
3. 审计该账号近 30 天的操作日志
4. 填写《安全事件报告》

## 密钥轮换计划
- **个人账号**：每 90 天
- **服务账号/API Key**：每 180 天
- **数据库密码**：每 180 天
- **SSL 私钥**：每年
`,
      categoryId: catSEC.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '访问控制管理规范',
      slug: 'access-control-policy',
      content: `# 访问控制管理规范

## 核心原则：最小权限原则（Least Privilege）
> 每个用户/服务只拥有完成其工作所必需的**最小权限**，不多不少。

## 权限申请流程

\`\`\`
申请人提交 → 直属主管审批 → 系统负责人审批 → IT 开通 → 记录归档
\`\`\`

### 申请单必填内容
1. 申请人及所属部门
2. 申请的系统/资源名称
3. 需要的权限级别（只读 / 读写 / 管理员）
4. 业务原因
5. 权限有效期（长期 / 临时）

## 权限级别定义

| 级别 | 说明 | 示例 |
|------|------|------|
| 只读 | 仅查看，不可修改 | 报表查看、日志查询 |
| 读写 | 可修改数据 | 内容编辑、配置修改 |
| 管理员 | 完全控制 | 系统配置、用户管理 |

## 定期审计（每季度）

### 审计清单
- [ ] 离职人员权限已全部回收
- [ ] 转岗人员权限已调整
- [ ] 临时权限已到期回收
- [ ] 管理员账号数量合理（≤ 3 人/系统）
- [ ] 无共享账号（除非经审批）

## 特权账号管理

### 生产服务器 root 权限
- **禁止直接使用 root 登录**
- 使用 \`sudo\` 执行特权命令
- 所有 \`sudo\` 操作记录到审计日志

### 数据库管理员权限
- 生产库 DBA 权限仅限 2 人
- 数据修改须走变更工单
- 敏感数据查询须脱敏

## 紧急权限流程
如遇 P0 故障需要临时提权：
1. 先操作后补单（事后 24h 内补齐审批）
2. 操作全程录屏
3. 故障解决后立即回收
`,
      categoryId: catSEC.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '安全事件响应流程',
      slug: 'security-incident-response',
      content: `# 安全事件响应流程

## 事件分类

| 级别 | 定义 | 响应时间 | 示例 |
|------|------|---------|------|
| S0 | 严重安全事件 | 15 分钟 | 生产数据泄露、APT 攻击、勒索软件 |
| S1 | 高危安全事件 | 1 小时 | 服务器被入侵、DDoS 攻击 |
| S2 | 中危安全事件 | 4 小时 | 钓鱼邮件攻击、异常登录 |
| S3 | 低危安全事件 | 24 小时 | 端口扫描、弱密码告警 |

## S0/S1 响应步骤

### 第 1 阶段：遏制（Containment）
\`\`\`
1. 确认事件 → 通知安全负责人
2. 隔离受影响主机（断网 / 关机）
3. 冻结受影响账号
4. 保留现场证据（内存 dump、磁盘快照、日志）
\`\`\`

### 第 2 阶段：调查（Investigation）
\`\`\`bash
# 检查异常进程
ps aux --sort=-%cpu | head -20

# 检查异常网络连接
netstat -antp | grep ESTABLISHED

# 检查最近的登录记录
last -20
lastb -20  # 失败登录

# 检查 crontab 异常任务
cat /etc/crontab
crontab -l

# 审计日志
ausearch -m avc,user_login -ts recent
\`\`\`

### 第 3 阶段：根除（Eradication）
- 清除恶意文件/后门
- 修复漏洞
- 重置所有受影响密码
- 从已知干净备份恢复（如需要）

### 第 4 阶段：恢复（Recovery）
- 逐步恢复服务
- 加强监控
- 持续观察 72 小时

### 第 5 阶段：复盘（Post-Mortem）
- 72 小时内输出《安全事件报告》
- 识别流程缺陷并改进
- 更新安全策略和防护规则

## 通知机制
- **S0**：立即通知 CTO + CEO
- **S1**：1 小时内通知技术 VP
- **涉及用户数据泄露**：按法律法规通知监管机构和用户
`,
      categoryId: catSEC.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '数据分类与保护标准',
      slug: 'data-classification',
      content: `# 数据分类与保护标准

## 数据分类

| 级别 | 标签 | 定义 | 示例 |
|------|------|------|------|
| L4 | 绝密 | 泄露导致严重损失 | 用户密码哈希、支付密钥、CA 私钥 |
| L3 | 机密 | 泄露导致较大损失 | 客户合同、财务报表、员工薪资 |
| L2 | 内部 | 仅限公司内部 | 内部文档、项目计划、技术架构 |
| L1 | 公开 | 可对外发布 | 产品手册、公开 API 文档、招聘 JD |

## 各级别保护要求

### L4 — 绝密
- 🔐 传输：TLS 1.3 及以上
- 🔐 存储：AES-256 加密
- 🔐 访问：双人认证
- 🔐 审计：每次访问记录日志
- 🔐 脱敏：**禁止**在非生产环境使用真实数据

### L3 — 机密
- 🔐 传输：TLS 1.2 及以上
- 🔐 存储：数据库级别加密
- 🔐 访问：基于角色的访问控制
- 🔐 脱敏：测试环境须脱敏

### L2 — 内部
- 🔒 传输：内网或 VPN
- 🔒 访问：需登录公司账号

### L1 — 公开
- ✅ 无特殊要求

## 数据脱敏规则

| 数据类型 | 脱敏方式 | 示例 |
|---------|---------|------|
| 手机号 | 中间 4 位掩码 | 138****1234 |
| 身份证 | 后 4 位掩码 | 310***********1234 |
| 邮箱 | 前半部分掩码 | t***@example.com |
| 银行卡号 | 仅保留后 4 位 | ****1234 |

## 数据备份要求
- L3/L4 数据必须加密备份
- 备份介质必须异地存储
- 备份恢复定期演练（每季度）

## 数据销毁
- L3/L4 数据销毁须使用安全擦除（DoD 5220.22-M 标准，3 次覆写）
- 物理介质销毁须粉碎或消磁
`,
      categoryId: catSEC.lastInsertRowid, authorId: 1, status: 'published'
    },

    // === 开发规范 (4篇) ===
    {
      title: '代码提交规范',
      slug: 'git-commit-convention',
      content: `# 代码提交规范

## Commit Message 格式

遵循 **Conventional Commits** 规范：

\`\`\`
<type>(<scope>): <subject>

<body>

<footer>
\`\`\`

### Type 类型

| Type | 说明 | 示例 |
|------|------|------|
| feat | 新功能 | feat(user): 添加登录接口 |
| fix | Bug 修复 | fix(order): 修复金额计算精度问题 |
| docs | 文档更新 | docs(readme): 更新部署说明 |
| style | 代码格式 | style: 统一缩进为 2 空格 |
| refactor | 重构 | refactor(auth): 抽取 token 验证逻辑 |
| perf | 性能优化 | perf(query): 添加数据库索引 |
| test | 测试 | test(order): 添加订单取消测试 |
| chore | 构建/工具 | chore(deps): 升级依赖版本 |
| ci | CI/CD | ci: 添加自动化部署流水线 |

### 示例

#### 简单提交
\`\`\`
feat(user): 添加手机号验证码登录
\`\`\`

#### 详细提交（推荐）
\`\`\`
fix(payment): 修复微信支付回调签名验证失败

问题原因：微信支付 V3 API 回调签名验证需要
使用 API V3 密钥而非商户密钥。

解决方案：在配置文件中区分 api_v3_key 和 mch_key，
回调验签时使用 api_v3_key。

Closes #1234
\`\`\`

## 分支命名规范

| 类型 | 格式 | 示例 |
|------|------|------|
| 功能分支 | feature/描述 | feature/user-login |
| 修复分支 | fix/描述 | fix/order-amount-precision |
| 热修复 | hotfix/描述 | hotfix/payment-crash |
| 发布分支 | release/版本号 | release/v1.2.0 |

## 提交频率
- **频繁提交，小步快跑**：每完成一个独立的功能点就提交
- 提交前确保代码**可编译通过**
- **禁止**提交包含编译错误的代码

## 禁止事项
- ❌ 提交调试代码（console.log / print / debugger）
- ❌ 提交敏感信息（API Key、密码、证书）
- ❌ 提交大文件（> 1MB 用 Git LFS）
- ❌ force push 到 main/master 分支
`,
      categoryId: catDEV.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '代码审查（Code Review）标准',
      slug: 'code-review-standard',
      content: `# 代码审查（Code Review）标准

## 审查原则
> Code Review 的目标是**知识共享 + 质量保障**，而非挑错。

## 审查流程
\`\`\`
发起 MR → 自动检查通过 → 至少 1 人 Approve → 合并
\`\`\`

## MR 要求
- [ ] 关联 Issue / 需求文档
- [ ] 描述清楚改了什么、为什么改
- [ ] 包含必要的截图或测试结果
- [ ] 单元测试通过
- [ ] Lint 检查通过

## 审查清单

### 🔍 正确性
- [ ] 逻辑是否完整？边界条件是否处理？
- [ ] 错误处理是否合理？（不吞异常，不暴露敏感信息）
- [ ] 并发安全？（共享状态是否有锁保护）

### 🔍 安全性
- [ ] 用户输入是否经过校验和转义？
- [ ] SQL 是否使用参数化查询？
- [ ] 是否存在权限绕过风险？

### 🔍 性能
- [ ] 是否存在 N+1 查询？
- [ ] 循环中是否有不必要的 DB/IO 操作？
- [ ] 数据量大时是否需要分页？

### 🔍 可维护性
- [ ] 命名是否清晰、表意？
- [ ] 函数是否单一职责（< 50 行为佳）？
- [ ] 是否有必要的注释（解释 Why，而非 What）？

## 审查评论格式

\`\`\`
[NIT]  —— 小建议，可忽略
[SUG]  —— 建议修改，但非强制
[BLK]  —— 阻塞合并，必须修改
[Q]    —— 疑问，请解释
\`\`\`

## 响应时间要求
| 类型 | 期望响应时间 |
|------|-------------|
| 普通 MR | 4 小时内 |
| 紧急修复 MR | 1 小时内 |
| 超过 24h 无响应 | 升级到 Tech Lead |

## 禁止事项
- ❌ "LGTM" 式敷衍审查
- ❌ 长期挂起 MR 不处理
- ❌ 未审查直接合并（紧急修复除外，须事后补审）
`,
      categoryId: catDEV.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '生产环境发布流程',
      slug: 'production-release-process',
      content: `# 生产环境发布流程

## 发布时间窗口
- **常规发布**：每周四 14:00-17:00
- **紧急发布**：随时，但需 Tech Lead + 运维主管双审批
- **禁止发布**：周五 17:00 后、节假日前一天

## 发布前检查清单

### 开发侧
- [ ] 所有测试通过（单元测试 + 集成测试）
- [ ] Code Review 完成
- [ ] 数据库迁移脚本已准备并测试
- [ ] 发布说明 (Release Notes) 已编写
- [ ] 回滚方案已确认

### 运维侧
- [ ] 数据库备份已完成（发布前 1 小时内）
- [ ] 监控告警已临时静音（发布窗口内）
- [ ] 发布机器已从负载均衡摘除（灰度发布）

## 发布方式

### 灰度发布（推荐）
\`\`\`
1. 部署到 1 台灰度机器
2. 验证 5 分钟（冒烟测试）
3. 逐步扩大到 10% → 50% → 100%
4. 每步观察 3 分钟
\`\`\`

### 蓝绿部署
\`\`\`
1. 部署完整新环境（Green）
2. 测试通过后切换流量
3. 保留旧环境（Blue）30 分钟用于快速回滚
\`\`\`

## K8s 发布命令
\`\`\`bash
# 更新镜像
kubectl set image deployment/app-deployment \\
  app=registry.example.com/app:v1.2.3 -n production

# 查看发布状态
kubectl rollout status deployment/app-deployment -n production

# 快速回滚
kubectl rollout undo deployment/app-deployment -n production
\`\`\`

## 发布后验证
- [ ] 冒烟测试通过（核心功能可用）
- [ ] 错误率未上升（对比发布前 10 分钟）
- [ ] 响应时间未恶化
- [ ] 数据库连接池正常

## 回滚触发条件
- 错误率上升 > 2x
- P99 延迟上升 > 3x
- 出现 P0 告警
- 用户投诉 ≥ 3 起

## 发布记录
每次发布后在 Wiki 记录：
- 发布时间、版本号、发布人
- 数据库迁移内容
- 发布结果（成功/回滚）
`,
      categoryId: catDEV.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: 'API 接口设计规范',
      slug: 'api-design-guidelines',
      content: `# API 接口设计规范

## RESTful 设计原则

### URL 命名
\`\`\`
GET    /api/v1/users          # 获取用户列表
GET    /api/v1/users/:id      # 获取单个用户
POST   /api/v1/users          # 创建用户
PUT    /api/v1/users/:id      # 完整更新用户
PATCH  /api/v1/users/:id      # 部分更新用户
DELETE /api/v1/users/:id      # 删除用户
\`\`\`

### 命名约定
- 使用名词复数（users，而非 user）
- 使用小写 + 连字符（order-items，而非 orderItems）
- 避免深层嵌套（最多 2 层：/users/:id/orders）

## 请求规范

### 请求头
\`\`\`
Content-Type: application/json
Authorization: Bearer <token>
X-Request-Id: <uuid>
\`\`\`

### 分页参数
\`\`\`
GET /api/v1/users?page=1&page_size=20&sort=-created_at&q=search_keyword
\`\`\`

## 响应规范

### 成功响应
\`\`\`json
{
  "code": 0,
  "message": "success",
  "data": { ... },
  "request_id": "uuid"
}
\`\`\`

### 列表响应
\`\`\`json
{
  "code": 0,
  "message": "success",
  "data": {
    "items": [...],
    "total": 150,
    "page": 1,
    "page_size": 20
  }
}
\`\`\`

### 错误响应
\`\`\`json
{
  "code": 40001,
  "message": "参数校验失败：email 格式不正确",
  "detail": {
    "field": "email",
    "reason": "invalid_format"
  },
  "request_id": "uuid"
}
\`\`\`

## HTTP 状态码

| 状态码 | 说明 | 使用场景 |
|--------|------|---------|
| 200 | OK | 请求成功 |
| 201 | Created | 创建成功 |
| 204 | No Content | 删除成功 |
| 400 | Bad Request | 参数错误 |
| 401 | Unauthorized | 未认证 |
| 403 | Forbidden | 无权限 |
| 404 | Not Found | 资源不存在 |
| 409 | Conflict | 资源冲突 |
| 422 | Unprocessable | 语义错误 |
| 429 | Too Many | 请求限流 |
| 500 | Internal Error | 服务端异常 |

## 版本管理
- URL 路径版本化：\`/api/v1/\`、\`/api/v2/\`
- 大版本间可存在不兼容变更
- 旧版本至少维护 6 个月（废弃 → 下线）
`,
      categoryId: catDEV.lastInsertRowid, authorId: 1, status: 'published'
    },

    // === 行政管理 (4篇) ===
    {
      title: '办公设备申领流程',
      slug: 'office-equipment-request',
      content: `# 办公设备申领流程

## 标准配置

| 岗位 | 设备 | 规格 |
|------|------|------|
| 开发工程师 | 笔记本电脑 | MacBook Pro 14" / ThinkPad X1 |
| 设计师 | 笔记本电脑 + 显示器 | MacBook Pro 16" + 27" 4K 显示器 |
| 运营/行政 | 笔记本电脑 | MacBook Air / ThinkPad T 系列 |
| 全员 | 外接显示器 | 24" 2K（可选） |

## 申领流程
\`\`\`
提交申请 → 主管审批 → IT 确认库存 → 采购/出库 → 资产登记
\`\`\`

### 1. 新员工入职设备
- HR 在入职前 5 个工作日内提交申请
- IT 在入职前 2 个工作日内完成设备准备

### 2. 设备升级/更换
- 设备使用满 3 年可申请升级
- 设备故障由 IT 评估后确定维修或更换
- 意外损坏须提交情况说明

## 设备归还
- 离职时全部设备归还
- 转岗时按新岗位标准调整
- 设备借用不得超过 30 天

## 资产登记
每台设备须登记以下信息：
\`\`\`
资产编号: ASSET-YYYY-NNNN
设备型号: MacBook Pro 14" (2025)
序列号:   XXXXXXXX
使用人:   张三
部门:     技术部
领用日期: 2026-01-15
\`\`\`

## 耗材申领
- 文具、纸张等每月集中申领一次（每月 5 日）
- 特殊耗材随用随申领
`,
      categoryId: catADMIN.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '会议室使用规范',
      slug: 'meeting-room-policy',
      content: `# 会议室使用规范

## 会议室资源

| 会议室 | 容量 | 设备 | 位置 |
|--------|------|------|------|
| 星辰 | 20 人 | 投影仪 + 白板 + 视频会议 | 3F-A |
| 远航 | 10 人 | 电视 + 白板 | 3F-B |
| 云端 | 6 人 | 白板 | 2F-A |
| 灯塔 | 4 人 | 白板 | 2F-B |

## 预约规则
- 通过企业日历预约，先到先得
- 单次会议最长 2 小时
- 可提前 2 周预约
- 取消预约须提前 30 分钟

## 使用规范

### 会议前
- [ ] 提前 5 分钟到场准备
- [ ] 测试投影/视频会议设备
- [ ] 准备会议议程

### 会议后
- [ ] 清理白板
- [ ] 关闭投影仪/电视
- [ ] 椅子归位
- [ ] 带走个人物品和垃圾

## ⚠️ 注意事项
- 准时开始，准时结束（超时 5 分钟未到场视为放弃）
- 禁止在会议室内用餐（瓶装水除外）
- 视频会议结束后断开连接（保护隐私）
- 发现设备故障立即报 IT

## 违规处理
- 累计 3 次不清理 → 通报部门
- 累计 5 次 → 取消预约权限 1 个月

## 特殊情况
- 临时需要大会议室 → 联系行政协调
- 客户来访 → 提前通知行政准备茶歇
`,
      categoryId: catADMIN.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '差旅报销制度',
      slug: 'travel-expense-policy',
      content: `# 差旅报销制度

## 出差申请
- 提前 3 个工作日在 OA 系统提交出差申请
- 注明出差目的、行程、预算
- 主管 + 部门负责人双审批

## 交通标准

| 交通工具 | 标准 | 说明 |
|---------|------|------|
| 飞机 | 经济舱 | 飞行 > 4h 可选商务舱 |
| 高铁 | 二等座 | 行程 > 5h 可选一等座 |
| 市内交通 | 出租车/网约车 | 实报实销 |
| 自驾 | 1.2 元/km | 含油费 + 过路费 |

## 住宿标准

| 城市等级 | 标准（每晚） | 示例城市 |
|---------|------------|---------|
| 一线 | 500 元 | 北京、上海、广州、深圳 |
| 二线 | 400 元 | 杭州、成都、武汉、南京 |
| 其他 | 300 元 | 其他城市 |

## 餐补标准
- 出差日餐补：80 元/天
- 当日往返不享受住宿费，但可享受餐补
- 会议/培训含餐的，相应餐次不重复报销

## 报销流程
\`\`\`
出差结束 → 3 个工作日内提交报销 → 主管审批 → 财务审核 → 打款
\`\`\`

### 报销附件要求
- [ ] 出差申请单（已审批）
- [ ] 交通票据（机票行程单/火车票/打车发票）
- [ ] 住宿发票（含酒店水单）
- [ ] 其他费用发票

## 发票要求
- 必须开具**公司全称 + 税号**
- 电子发票须 PDF 格式
- 发票金额与报销金额一致

## 禁止事项
- ❌ 虚报费用（一经发现按严重违纪处理）
- ❌ 借出差名义旅游
- ❌ 超标消费未经审批
`,
      categoryId: catADMIN.lastInsertRowid, authorId: 1, status: 'published'
    },
    {
      title: '访客接待流程',
      slug: 'visitor-reception',
      content: `# 访客接待流程

## 访客类型

| 类型 | 示例 | 审批要求 |
|------|------|---------|
| 业务访客 | 客户、合作伙伴 | 接待人提前 1 天报备 |
| 面试候选人 | 应聘者 | HR 提前 1 天报备 |
| 政府/监管 | 检查人员 | 立即通知行政 + 法务 |
| 临时访客 | 快递、维修 | 前台登记即可 |

## 接待流程

### 1. 访客预约（接待人）
- 填写《访客登记表》：姓名、手机号、来访目的、接待人
- 提交行政备案
- 通知前台

### 2. 到访登记（前台）
- 核对身份证件
- 发放访客卡
- 通知接待人下楼接引

### 3. 办公区规范
- 访客必须在接待人陪同下活动
- 禁止在办公区拍照
- 禁止连接公司内部 WiFi
- 禁止进入机房和敏感区域

### 4. 离开签退
- 接待人送访客至前台
- 归还访客卡
- 登记离开时间

## VIP 客户接待（额外准备）
- [ ] 预约专用会议室
- [ ] 准备茶歇/午餐
- [ ] 准备公司介绍材料
- [ ] 确认停车位
- [ ] 准备伴手礼（如需）

## 面试候选人接待
- 前台通知 HR 接引
- 提供饮水
- 引导至面试间
- 面试结束后送出

## 安全提醒
- ⚠️ 不明身份人员不得进入办公区
- ⚠️ 访客卡每日回收清点
- ⚠️ 发现可疑行为立即通知行政
`,
      categoryId: catADMIN.lastInsertRowid, authorId: 1, status: 'published'
    },
  ];

  // 逐条插入
  for (const sop of sopData) {
    db.createDocument(sop.title, sop.slug, sop.content, sop.categoryId, sop.authorId, sop.status);
  }
  console.log(`✅ 已创建 ${sopData.length} 篇 SOP 文档`);

  // 打印汇总
  console.log('\n📋 ====== 种子数据汇总 ======');
  console.log('👤 用户账号：');
  console.log('   admin   / admin123   (管理员 — 全部权限)');
  console.log('   zhangsan / editor123  (编辑者 — 可新建和编辑)');
  console.log('   lisi    / viewer123  (观察者 — 只读)');
  console.log('\n📁 分类：IT运维 / 人力资源 / 信息安全 / 开发规范 / 行政管理');
  console.log('📄 文档：20 篇 SOP（每分类 4 篇）');
  console.log('\n🚀 启动服务：npm start');
  console.log('   然后访问 http://localhost:3000\n');
}

seed().catch(err => {
  console.error('种子数据注入失败:', err);
  process.exit(1);
});
