# Nexora 开发进度

> **用途：** 本文件是项目执行进度的单一、快速查看入口。每完成、暂停或恢复一个任务时都应同步更新；详细需求、边界与验收标准以 [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 为准。
>
> **最后更新：** 2026-12-16
> **当前阶段：** T09 — 版本历史、回收站与搜索（未开始）
> **当前分支：** `main`
> **最新本地提交：** `4f7c003 完成T06文件上传与T07预览下载功能`

## 当前状态

| 阶段 | 状态 | 完成内容 / 当前阻塞 |
|---|---|---|
| T00 初始化工程 | 已完成 | Next.js、TypeScript、ESLint、基础环境模板与本地启动配置。 |
| T01 设计系统与应用外壳 | 已完成 | 仅深色模式、应用壳、概览/文件/编辑器/预览静态路由及浏览器验收。 |
| T02 Turso 与 Drizzle | 已完成 | Schema、迁移、Turso 服务端连接层与健康检查；双机迁移结构验收已确认。 |
| T03 单账号认证 | 已完成 | bcrypt、首次管理员初始化、HMAC 保护的不透明 Session、登录/退出 API、受保护路由和浏览器验收。 |
| T04 文件夹与文档元数据 | 已完成 | 用户隔离的文件夹/文档元数据服务、树形目录、面包屑、唯一性校验、非法移动防护、软删除、API 与文件库界面。 |
| T05 Kodo 私有存储接入 | 已完成 | 服务端 Kodo 签名模块、对象 Key 约定、域名自动发现和受保护 API。 |
| T06 上传与文件库 | 已完成 | 受控上传意图、精确 Key/MIME/大小令牌、Kodo 对象复核、首版本元数据持久化；支持在指定文件夹上传并刷新列表。 |
| T07 预览与下载 | 已完成 | 图片原色预览、PDF.js 分页预览、Markdown 服务端读取与代码高亮、短时签名 URL 自动刷新、受控下载及归属/版本校验。 |
| T08 Markdown 编辑与冲突 | 已完成 | 新建/打开 Markdown、实时预览、显式保存、版本号乐观并发控制、Kodo 新对象 + 数据库事务更新当前版本与搜索索引、409 冲突重新加载 / 保留本地副本。 |
| T09–T10 | 未开始 | 必须按 [开发计划](DEVELOPMENT-PLAN.md) 中的前置顺序执行。 |

## 下一任务：T09 — 版本历史、回收站与搜索

开始前先阅读：

1. [AGENTS.md](../AGENTS.md)
2. [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 中 T09 清单，以及 T06/T07/T08 的版本、对象和并发控制约束
3. [README.md](../README.md)

### 实施边界

- 显示 Markdown 与二进制文件版本历史；恢复历史版本时创建一个新的当前版本，不覆盖历史对象。
- 回收站保留期限和永久删除二次确认。
- 名称搜索为首版必做；Markdown 全文搜索使用 Turso 可支持的 FTS 方案，确认其迁移和中文分词限制。
- 写 Next.js 代码前，依照 `AGENTS.md` 阅读当前安装版本的 Next.js 文档。
- 按 RED → GREEN → REFACTOR → 完整验证流程执行；除非用户明确要求，不自动提交或推送。

### T08 完成记录

- **编辑加载：** 新增 `GET /api/documents/[documentId]/edit`，校验用户与文档归属后读取当前版本对象内容；新建且尚无版本的 Markdown 返回空内容与版本 0。
- **保存 API：** 新增 `POST /api/documents/[documentId]/save`，顺序执行 Session 校验 → 预期版本号校验 → 写入 Kodo 新版本对象 → 数据库事务插入版本、更新当前版本与大小、写入 `markdown_search` 纯文本索引。
- **冲突处理：** 版本不匹配返回 409 与远端版本号/更新时间；事务内再次校验版本，冲突或事务失败时把已写入对象记录到 `storage_cleanup_queue`，不会当作保存成功。
- **迁移：** 新增 `storage_cleanup_queue` 表及 `drizzle/0002_nervous_ultron.sql`，已执行 `pnpm db:migrate`。
- **界面：** 编辑器支持新建 Markdown、打开已有文档、实时 Markdown/代码高亮预览、显式保存、脏状态提示、409 冲突提示，以及“重新加载远端”“保留本地副本”两个选择；文件库与编辑器均有入口。
- **测试：** 新增 `tests/editor.test.mjs`、`tests/e2e/editor.spec.ts`，覆盖匿名拒绝、首次保存、基于旧版本保存返回 409、本地副本下载、重新加载远端后保存为新版本。

### T07 完成记录

- **预览 API：** 新增 `GET /api/documents/[documentId]/preview`，按 Session、文档归属与版本归属校验后返回元数据；Markdown 服务端从对象读取并校验 UTF-8，图片/PDF 返回短期私有读取链接与 `expiresAt`。
- **下载 API：** 新增 `GET /api/documents/[documentId]/download`，校验归属与版本后由服务端读取短期签名 URL 并流式返回附件，带 `Content-Disposition`。
- **读取链接：** `GET /api/storage/read-url` 支持可选 `versionId`，越权返回 403，不存在返回 404。
- **界面：** 文件库增加“预览”入口；预览页支持图片原色显示（`filter: none`）、PDF.js canvas 渲染与失败下载回退、Markdown + GFM + 代码高亮令牌、链接到期前自动刷新和手动刷新，不缓存长期私有 URL。
- **测试：** 新增 `tests/preview.test.mjs` 与 `tests/e2e/preview.spec.ts`；补充实测 Markdown 代码高亮、PNG 原色、PDF canvas 渲染、附件下载及版本篡改 404。

### T06 完成记录（摘要）

- 新增 `upload_intents` 与 migration `0001_sturdy_siren.sql`；创建意图时校验名称、类型、扩展名、大小、父目录及同级名称，令牌绑定对象 Key、MIME 与大小。
- 完成上传时校验用户、Key 前缀、客户端大小与 Kodo `stat` 的实际大小/MIME 后事务落库；创建意图时已修正 `folderId` 持久化，支持文件夹内上传。
- Kodo 私有域名不再依赖环境变量，改为通过 `listBucketDomains` 自动发现并探测可用协议。

## 已验证的质量门禁

本次 T08 实际通过：

```text
pnpm db:generate
pnpm db:migrate
pnpm lint
pnpm typecheck
pnpm test       # 32/32
pnpm test:e2e   # 15 passed
pnpm build
```

浏览器实测覆盖：新建/打开 Markdown、首次保存 v1、另一设备保存 v2、旧版本保存返回 409 并展示 v2 与远端时间、保留本地副本下载、重新加载远端后保存 v3。

## 本机配置检查

每台电脑都需要在被 Git 忽略的 `.env.local` 中维护真实配置。仅检查变量是否存在，不要将真实值写入代码、文档或聊天：

```dotenv
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://127.0.0.1:5173
INITIAL_ADMIN_USERNAME=ghost666
INITIAL_ADMIN_PASSWORD=
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=
QINIU_ACCESS_KEY=
QINIU_SECRET_KEY=
QINIU_BUCKET=
QINIU_ZONE=
QINIU_UPLOAD_HOST=
```

变量名模板见 [`.env.example`](../.env.example)。

## 更新规则

每次工作结束前更新本文件的以下内容：

1. 顶部“最后更新”“当前阶段”“最新本地提交”；
2. 状态表中的任务状态和实际结果；
3. “下一个任务”的边界、前置条件与可执行命令；
4. 已验证的命令和结果；
5. 任何明确的阻塞原因及需要用户提供的非敏感确认。

> 不在本文件记录 Token、密码、私钥、数据库 URL 的真实值，或任何可复用的 Session/Cookie 内容。
