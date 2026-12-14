# Nexora · Codex 工程执行约束

## 读取顺序

1. `docs/superpowers/specs/2026-12-14-nexora-design.md` 与同目录 `nexora-approved-ui.png`：已批准设计。
2. `docs/superpowers/plans/2026-12-14-nexora-fullstack.md`：唯一主执行顺序 T00–T29。
3. `docs/engineering/API-contract.md` 与 `schema-reference.sql`：工程契约和逻辑 schema（不是已部署迁移）。
4. `docs/superpowers/plans/2026-12-14-nexora-ui.md`：UI 验收参考，不重复执行为独立工程。
5. `docs/engineering/OPERATIONS.md`：发布闸门、成本、安全与恢复。

## 必须遵守

- 使用 Superpowers executing-plans 或 subagent-driven-development（宿主支持时）及 TDD；逐任务红绿回归并 commit。不要一次性生成整个工程、不跳过测试、不伪造结果。
- 本仓库无既有产品代码时才初始化；若有现有工程先检查并保持约定。只修改任务相关文件，禁止覆盖用户已有未提交改动。任务结束记录真实命令/输出/commit SHA。
- 禁止改变产品范围、最终 UI、Turso + Kodo 私有架构；禁止引入公开分享、注册、会员、Light Mode、全局左侧栏、付费组件或不必要微服务。P2 不实现。
- 全宽顶部导航56px，页面主体宽屏左右150–200px留白；目录树仅内容区；头像悬停显示存储用量，关闭时不常驻；只 Dark Mode（OpenCode 风格）。
- 真实云凭证只在服务端环境变量；默认本地 test adapter。未经用户确认禁止创建收费资源、购买、部署生产、执行破坏性迁移或清理真实用户数据。T00 缺凭证/费用确认记 BLOCKED；可继续不依赖真实云的本地实现，但不能标生产可用。
- 任何需要改变设计或新增收费依赖的阻断，写明选项/影响并等待用户审批。不要降低安全来绕过问题。
- 测试/fixtures 不进入生产。API owner 只能来自 session；所有写入做校验和必要 CAS/幂等；真实数据不记录日志。保留本地草稿与历史引用保护。
- 主执行计划中接口约定以 API contract 为准；若发现 schema/API 冲突，先写 ADR、更新受影响文档与测试，不能静默修改产品要求。
