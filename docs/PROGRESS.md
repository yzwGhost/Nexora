# Nexora 开发进度

> **用途：** 本文件是项目执行进度的单一、快速查看入口。每完成、暂停或恢复一个任务时都应同步更新；详细需求、边界与验收标准以 [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 为准。
>
> **最后更新：** 2026-12-15
> **当前阶段：** T05 — Kodo 私有存储接入（进行中）
> **当前分支：** `main`
> **最新远程提交：** `a42c6dc 调整本地服务端口为5173`

## 当前状态

| 阶段 | 状态 | 完成内容 / 当前阻塞 |
|---|---|---|
| T00 初始化工程 | 已完成 | Next.js、TypeScript、ESLint、基础环境模板与本地启动配置。 |
| T01 设计系统与应用外壳 | 已完成 | 仅深色模式、应用壳、概览/文件/编辑器/预览静态路由及浏览器验收。 |
| T02 Turso 与 Drizzle | 已完成 | Schema、首个 migration、Turso 服务端连接层、健康检查；两台电脑迁移验收已确认。 |
| T03 单账号认证 | 已完成 | bcrypt、首次管理员初始化、HMAC 保护的不透明 Session、登录/退出 API、受保护路由和浏览器验收（4/4）均已完成。 |
| T04 文件夹与文档元数据 | 已完成 | 用户隔离的文件夹/文档元数据服务、树形目录、面包屑、唯一性校验、非法移动防护、软删除、API 与文件库界面均已完成。 |
| T05 Kodo 私有存储接入 | 进行中 | 服务端 Kodo 签名模块、对象 Key 约定和受保护 API 已实现；等待私有配置后的实时签名验收。 |
| T06–T10 | 未开始 | 必须按 [开发计划](DEVELOPMENT-PLAN.md) 中的前置顺序执行。 |

## 当前任务：T05 — Kodo 私有存储接入

在开始前先阅读：

1. [AGENTS.md](../AGENTS.md)
2. [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 中 T05 清单、对象 Key 约定和数据/安全约束
3. [README.md](../README.md)

### 实施边界

- 仅在服务端读取 Kodo 凭据，浏览器和日志不得出现 SecretKey。
- 为每个对象使用计划中的 `nexora/{userId}/{documentId}/versions/...` Key 约定，禁止原始文件名充当对象 Key。
- 后端只生成受控、短期的上传凭证和私有读取链接。
- 不提前实现 T06 的文件上传界面或 Markdown 编辑业务。
- 写 Next.js 代码前，依照 `AGENTS.md` 阅读当前安装版本的 Next.js 文档。
- 按 RED → GREEN → REFACTOR → 完整验证流程执行；除非用户明确要求，不自动提交或推送。

### T05 当前实现与验证

- 已实现仅服务端加载的 Kodo SDK 包装、受限文件 MIME/大小策略、用户和文档版本范围内的对象 Key、短期上传凭证与短期私有读取链接。
- 上传凭证与私有读取 API 均要求当前认证用户，匿名请求已浏览器验收为 401；响应不包含 SecretKey。
- 已通过：`pnpm lint`、`pnpm typecheck`、`pnpm test`（22/22）、`pnpm build`；Kodo SDK 使用占位凭据的本地签名 API 验证成功。
- 待验收：填写每台电脑忽略的 `.env.local` 中 Kodo 私有 Bucket 配置后，运行条件化浏览器测试以验证真实短期上传凭证；不得提交或传递 AccessKey、SecretKey、Bucket 域名或 Token。

### 当前阻塞与恢复条件

- 当前停在 **T05 实时 Kodo 签名验收**：实现、静态/单元验收、生产构建和匿名 API 浏览器验收均已完成。
- 仍需在各电脑忽略的 `.env.local` 配齐私有 Bucket 的 `QINIU_ACCESS_KEY`、`QINIU_SECRET_KEY`、`QINIU_BUCKET`、`QINIU_ZONE`、`QINIU_UPLOAD_HOST` 与 `QINIU_PRIVATE_DOMAIN`，并确认 Bucket 为私有。
- 配置完成后执行 `pnpm test:e2e -- tests/e2e/kodo-storage.spec.ts`；条件化测试会真实签发短期上传凭证且不会输出私有配置值。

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

T04 完成时已实际通过：

```text
pnpm lint
pnpm typecheck
pnpm test       # 19/19
pnpm test:e2e   # 5/5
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
