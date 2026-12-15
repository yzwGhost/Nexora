# Nexora 开发进度

> **用途：** 本文件是项目执行进度的单一、快速查看入口。每完成、暂停或恢复一个任务时都应同步更新；详细需求、边界与验收标准以 [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 为准。
>
> **最后更新：** 2026-12-15
> **当前阶段：** T04 — 文件夹与文档元数据（未开始）
> **当前分支：** `main`
> **最新远程提交：** `a42c6dc 调整本地服务端口为5173`

## 当前状态

| 阶段 | 状态 | 完成内容 / 当前阻塞 |
|---|---|---|
| T00 初始化工程 | 已完成 | Next.js、TypeScript、ESLint、基础环境模板与本地启动配置。 |
| T01 设计系统与应用外壳 | 已完成 | 仅深色模式、应用壳、概览/文件/编辑器/预览静态路由及浏览器验收。 |
| T02 Turso 与 Drizzle | 已完成 | Schema、首个 migration、Turso 服务端连接层、健康检查；两台电脑迁移验收已确认。 |
| T03 单账号认证 | 已完成 | bcrypt、首次管理员初始化、HMAC 保护的不透明 Session、登录/退出 API、受保护路由和浏览器验收（4/4）均已完成。 |
| T04 文件夹与文档元数据 | 未开始 | 下一个实施任务。 |
| T05–T10 | 未开始 | 必须按 [开发计划](DEVELOPMENT-PLAN.md) 中的前置顺序执行。 |

## 下一个任务：T04 — 文件夹与文档元数据

在开始前先阅读：

1. [AGENTS.md](../AGENTS.md)
2. [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 中 T04 清单和数据/安全约束
3. [README.md](../README.md)

### 实施边界

- 先实现文件夹与文档的根目录、嵌套目录、唯一名称、重命名、移动和软删除。
- 所有查询和变更必须按当前认证用户的 `user_id` 限定。
- 移动文件夹时阻止移入自身或子代。
- 不提前实现 T05 的 Kodo、上传或 Markdown 编辑业务。
- 写 Next.js 代码前，依照 `AGENTS.md` 阅读当前安装版本的 Next.js 文档。
- 按 RED → GREEN → REFACTOR → 完整验证流程执行；除非用户明确要求，不自动提交或推送。

### T03 已完成的实现与验证

- 采用自维护、数据库持久化的 256-bit 不透明 Session；数据库仅保存由 `NEXTAUTH_SECRET` HMAC 后的 Token。
- 新增 bcrypt（cost 12）密码哈希、首次 `ghost666` 初始化、登录/退出/Session API、登录页和四个受保护工作区页面。
- 已通过：`pnpm lint`、`pnpm typecheck`、`pnpm test`（16/16）、`pnpm test:e2e`（4/4）、`pnpm build`。
- 浏览器验收已覆盖有效凭证登录、统一错误提示、`HttpOnly` Cookie、退出失效及数据库过期 Session 拒绝；不在 Git、文档或聊天中提供真实密码或密钥。

### 开始命令

```powershell
git status
git log -3 --oneline
git pull Nexora main
pnpm install
pnpm db:migrate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

本地开发服务使用 `http://127.0.0.1:5173`：

```powershell
pnpm dev
```

## 本机配置检查

每台电脑都需要在被 Git 忽略的 `.env.local` 中维护真实配置。仅检查变量是否存在，不要将真实值写入代码、文档或聊天：

```dotenv
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://127.0.0.1:5173
INITIAL_ADMIN_USERNAME=ghost666
INITIAL_ADMIN_PASSWORD=
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=
```

变量名模板见 [`.env.example`](../.env.example)。

## 已验证的质量门禁

T03 完成时已实际通过：

```text
pnpm lint
pnpm typecheck
pnpm test       # 16/16
pnpm test:e2e   # 4/4
pnpm build
pnpm peers check
```

Turso migration 已重复运行验证；T03 首次认证已创建管理员，因此远端数据库测试现在仅验证迁移后的预期表结构，不再要求业务表为空。后续开始新任务前，应先重新执行与该任务相关的基线检查。

## 更新规则

每次工作结束前更新本文件的以下内容：

1. 顶部“最后更新”“当前阶段”“最新远程提交”；
2. 状态表中的任务状态和实际结果；
3. “下一个任务”的边界、前置条件与可执行命令；
4. 已验证的命令和结果；
5. 任何明确的阻塞原因及需要用户提供的非敏感确认。

> 不在本文件记录 Token、密码、私钥、数据库 URL 的真实值，或任何可复用的 Session/Cookie 内容。
