# Phase 0 / T00 可行性探针记录

状态：**本地探针完成；真实云能力、费用与正式发布均 BLOCKED**。记录时间：2026-12-14，Asia/Shanghai；执行环境 Windows、Node 22.22.2、pnpm 11.5.2。下述 PASS 仅适用于实际运行的本地实例，不能外推至 Turso 远程实例、Kodo 私有 Bucket 或生产托管。

## 输入和操作边界

- 仓库开始时只有设计、契约和计划，没有产品代码；Git 工作树干净。进程未发现 `TURSO_DATABASE_URL`、`TURSO_AUTH_TOKEN` 或七牛凭证环境变量。未访问用户账户控制台、未创建数据库/Bucket/域名、未部署、未购买、未迁移真实数据、未发起计费请求。
- 本地：内存 libSQL 数据库、一次性 Markdown 文本和 Argon2 测试口令；零真实数据。本次单次测试对象大小为零，故“不超过 5 MB”并不等于验证了 Kodo 上传限制。
- 远程脚本默认只输出 BLOCKED。只有隔离测试库确认及授权开关均开启才允许 Turso **仅 SELECT 连通性**；Kodo 探针在缺少经审查的有界上传/清理实现前始终 BLOCKED，即使配了密钥也不会访问网络。不把连通性当作远程 CAS/事务通过。
- 无真实云响应、控制台截图、账单或 RTT；未记录密钥/签名。完整测试状态由探针命令逐项 JSON 输出，`BLOCKED` 不计为通过。

## 真实执行与结果

| 能力 | 状态 | 可复核证据和范围 |
|---|---|---|
| 本地并发 CAS | PASS | 两个同时执行的条件 UPDATE 中 1 个 `rowsAffected=1`，最终 `revision=2`。仅同一内存 libSQL client，**不证明多连接/远程**。 |
| 本地 FK、事务回滚、部分唯一索引 | PASS | `foreign_keys=1`，孤儿 INSERT 被拒；事务回滚后 0 行；活跃重名拒绝、已删重名允许。不是 T02 生产迁移。 |
| 本地中文搜索 | PASS | 绑定参数的 LIKE 查到“绘画”和单字“画”；本地 FTS5 trigram 对三字中文有命中。**远程扩展、词长、费用与性能未验证**。 |
| 本地 Markdown GFM 往返 | PASS | remark 解析/序列化/重解析在中文标题、任务、表格、代码上的 AST 相等；不代表字节格式相同。 |
| Milkdown 未知语法往返 | BLOCKED | 尚无富文本转换器验证；启用前需实测，若不保真则强制源码模式并提示，禁止静默转换。 |
| Node 与 Argon2id | PASS | 本地 Node 22.22.2；真实原生 Argon2id 哈希与验证成功，仅一次性口令，不存储。未证明目标宿主兼容。 |
| Turso 远程 CAS/FK/事务/唯一索引/中文索引/计量/快照 | BLOCKED | 无独立测试库、凭证及费用授权；**未请求远程服务**。远程连通性探针也未运行。 |
| Kodo 私有匿名 403、单 key 不覆盖/越权/超限、stat/删除、HTTPS/CORS/Range/disposition、正式域名/实际费用 | BLOCKED | 无独立私有测试 Bucket、正式 HTTPS 资源域名、凭证及费用授权；**未发送对象存储请求**。 |
| 宿主条款、运行时/请求限制/跨区 RTT、浏览器流式写出与缩略图 | BLOCKED | 未部署宿主或运行浏览器探针；不能从本机 Node 推断真实环境。 |
| AC-23 正式私有 HTTPS 与费用 | BLOCKED | 免费存储不等于免费 HTTPS 下载；没有账号控制台账单与正式域名证据，发布闸门不通过。 |

已运行命令及真实结果：

1. `pnpm install --ignore-scripts`：退出 0，依赖下载完成；Argon2 依赖的本地 hash/verify 随后成功。
2. `pnpm test -- tests/integration/probe.spec.ts`：初始 RED，退出 1；`Cannot find module '../../scripts/probe/turso'`（探针实现尚未建立）。第一次实现后 5 tests passed，退出 0。此任务的 bootstrap 与外部探针依据主计划以命令验收；模块缺失阶段不是云能力测试失败。
3. 首次 `pnpm probe:local`：退出 1，tsx 报 `Top-level await ... cjs`；加 ESM 包类型后重新运行，退出 0；本地 9 个 PASS、2 个 BLOCKED，没有 FAIL。
4. `pnpm exec tsc --noEmit --strict --module esnext --moduleResolution bundler --target es2022 --esModuleInterop --types node scripts/probe/local.ts scripts/probe/cloud.ts tests/integration/probe.spec.ts`：初次缺 Node 类型失败；固定 `@types/node@22.19.0` 后退出 0。
5. `pnpm probe:cloud`（无密钥、无授权）：退出 0；Turso 1 项、Kodo 7 项全为 BLOCKED，输出明确 `No remote request performed`。退出码 0 仅表示命令正常打印结果，**不是云探针通过**。

## 公开文档核对（不是账户级验证）

- [Turso 官方价格](https://turso.tech/pricing)：当前页面显示 Free 5 GB、500M 行读、10M 行写、3 GB sync、100 库、1 天点恢复；若启用超额计费，会按对应价格计费。账号实际计划仍需控制台核对。
- [七牛上传策略](https://developer.qiniu.com/products/kodo/development-guidelines/security/1-put-policy)：公开政策列出 `scope`、`insertOnly`、`fsizeLimit`、`deadline` 等；文档存在不证明真实 Bucket 对超限、覆盖或越权的实际响应。
- [七牛实际费用 FAQ](https://developer.qiniu.com/faq/account-finance/12990-real-spending-detail-describe)：CDN 回源免费项不可代替直接外网流出和 HTTPS CDN 费用；用户实际计费路径需控制台账单验证。
- [七牛创建空间说明](https://developer.qiniu.com/products/kodo/kodo-console-guide/bucket-management/0-the-new-space)：测试域名仅供测试且有回收期限，不可用于生产。正式私有 HTTPS 域名尚未提供。
- [Vercel Hobby 计划](https://vercel.com/docs/plans/hobby.md)：存在免费层与函数限制；个人非商业合规和实际地域/运行兼容尚未测试，不部署。若不合规，须由用户选择合规 Node 容器宿主及费用。

## 技术决策、待验证矩阵与安全 fallback

- **版本决定（仅 T00 探针工具链）：** Node 22.22.2、pnpm 11.5.2；包精确版本和 lockfile 见 `package.json`。Next.js/React/Drizzle/Milkdown 的目标版本待 T01/对应任务正式验证；不得宣称应用已初始化完成。
- 真实 Turso 需要在**独立可丢弃测试库**中验证双连接并发 CAS、FK 连接级生效、ROLLBACK、部分唯一索引、中文短词/trigram 与受限 LIKE、行读写计量、快照和数据库大小。若 trigram 失败，则采用参数化/转义并限定 owner/active/分页的 LIKE；核心事务/CAS/FK 不通过则依赖它们的功能不得生产上线。
- Kodo 需要经费用与测试资源确认后，采用总量≤5 MB 的一次性对象，通过私有匿名请求、严格单 key token、insertOnly、fsizeLimit、stat、不可覆盖、错 key 拒绝、HTTPS、CORS、Range 和下载 disposition 实测；记录脱敏状态码、耗时、地域、token 到期与清理结果，对比实际控制台免费额度/账单。清理只针对该探针自己的对象；清理失败保留占用并记录工单，不能假装零成本。核心私有 HTTPS 或额度路径不通过，阻断上线，不降级 HTTP/公开 Bucket。
- 富文本未知语法若不能保真，明确显示“此文档仅可在源码模式编辑”，原文不转换。浏览器若不能流式导出大 ZIP，改为分卷/逐项下载；不整包进内存。宿主不满足条款或兼容，采用合规 Node 容器候选，经费用决定后才部署。
- 继续 T01 起不依赖真实云的本地适配/测试；云相关验收保持 BLOCKED，不能据此标记 P0/P1 或 V1.0 完成。
