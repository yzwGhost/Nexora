# Nexora V1.0 · Codex 全栈工程交付包

这是正式批准的产品规格、UI 参考图、实施计划和工程契约，不是已开发完成的应用。设计批准日期 2026-12-14。

## 开始开发

解压并将本目录内容复制到目标项目仓库根目录。空仓库可由 Codex 初始化 Git；已有仓库先检查，不覆盖已有代码。让 Codex 读取 `AGENTS.md`，从 `docs/superpowers/plans/2026-12-14-nexora-fullstack.md` 的 T00 开始，按任务逐项执行。主计划覆盖 P0/P1，旧 UI 子计划仅作视觉与组件参考。

## 文件

| 路径 | 作用 |
|---|---|
| `AGENTS.md` | Codex 强制执行规则 |
| `docs/superpowers/specs/2026-12-14-nexora-design.md` | 已批准产品设计及31项验收 |
| `docs/superpowers/specs/nexora-approved-ui.png` | 最终视觉基准 |
| `docs/superpowers/plans/2026-12-14-nexora-fullstack.md` | 30项全栈任务（T00–T29） |
| `docs/superpowers/plans/2026-12-14-nexora-ui.md` | UI 子计划参考 |
| `docs/engineering/schema-reference.sql` | 26张表逻辑 SQL 参考、索引约束 |
| `docs/engineering/API-contract.md` | v1 路由与 DTO、错误码、授权 |
| `docs/engineering/OPERATIONS.md` | 部署、运营、安全、费用与恢复 |
| `docs/engineering/TRACEABILITY.md` | 验收映射与静态复核说明 |
| `CODEX-START.md` | 可直接复制给 Codex 的执行指令 |

## 注意

未连接真实 Turso/Kodo，没有真实云测试/生产部署。SQL 参考在本地 SQLite 验证过语法，生产迁移必须由 T02 翻译并在 Turso 验证。具体软件版本、宿主和区域由 Phase 0 验证。Kodo HTTPS/域名可能产生费用，Vercel Hobby 有非商业用途限制。未获授权不得开通收费项目或投入生产。
