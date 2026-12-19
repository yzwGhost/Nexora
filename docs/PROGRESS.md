# Nexora 开发进度

> **用途：** 本文件是项目执行进度的单一、快速查看入口。每完成、暂停或恢复一个任务时都应同步更新；详细需求、边界与验收标准以 [DEVELOPMENT-PLAN.md](DEVELOPMENT-PLAN.md) 为准。
>
> **最后更新：** 2026-12-19
> **当前阶段：** T10 — 已完成（自动化双会话验收通过；真实第二台电脑可按 [交付与运维手册](DELIVERY.md) 复核）
> **当前分支：** `main`
> **最新本地提交：** `23f20db 完成T10双机验收、备份与交付`
> **界面方案：** Tailwind CSS v4 + shadcn/ui（2026-12-16 全项目迁移完成）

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
| T09 版本历史、回收站与搜索 | 已完成 | 版本历史查看与恢复为新版本、回收站 30 天保留/恢复/永久删除、名称搜索与 Markdown FTS5 全文搜索。 |
| T10 双机验收、备份与交付 | 已完成 | 双独立浏览器会话验收上传/预览/下载/编辑/冲突、响应式无溢出、安全与错误提示检查、交付备份与凭证轮换手册。 |
| UI 组件库迁移 | 已完成 | 全项目由自定义 CSS 迁移到 Tailwind CSS v4 + shadcn/ui；登录、应用壳、概览、文件库、编辑器、预览、回收站与 PDF 预览均改用 shadcn 组件与工具类。 |
| 图片库瀑布流 | 已完成（2026-12-19） | 新增图片分类与图片元数据（分类、收藏、备注）；新增 /api/images 系列接口、瀑布流界面、搜索/排序/新建分类、大图预览（胶片条、分类调整、备注、收藏、复制链接、下载、移入回收站）、图片上传与响应式宽屏布局。 |

## 交付状态

T00–T10 的代码、测试与交付文档均已完成。真实第二台电脑可按 [交付与运维手册](DELIVERY.md) 的 1.3 节清单执行人工复核；自动化已使用两个独立浏览器上下文模拟双会话完成上传、预览、下载、编辑与 409 冲突验证。

界面已统一迁移到 Tailwind CSS v4 + shadcn/ui。

### UI 组件库迁移记录（2026-12-16）

- **基础设施：** 引入 `tailwindcss`、`@tailwindcss/turbopack`、`tw-animate-css`、`cn`、`class-variance-authority`、`lucide-react`、`radix-ui`；新增 `next.config.ts`、`components.json`、`lib/utils.ts`，并在 `app/globals.css` 中建立 Tailwind v4 `@theme inline` 与 shadcn 语义令牌映射。
- **组件：** 通过 shadcn CLI 添加 `button`、`input`、`label`、`card`、`badge`、`alert`、`separator`、`dialog`、`dropdown-menu`、`avatar`、`tooltip`、`skeleton`、`table`、`progress` 共 14 个组件。
- **页面迁移：** 登录页、工作空间外壳、概览、文件库、编辑器、预览页、回收站与 PDF 预览全部改用 shadcn/ui 组件与 Tailwind 工具类；移除旧组件 CSS，仅保留设计令牌、基础样式、Markdown/PDF 内容样式与兼容钩子。
- **验证：** `pnpm lint`、`pnpm typecheck`、`pnpm test`（38/38）、`pnpm test:e2e`（21 passed）、`pnpm build` 全部通过。
- **提交状态：** 本次 UI 迁移改动位于当前工作区，尚未提交。

### 图片库实施记录（2026-12-19）

- **数据层：** 新增 `image_categories` 表；`documents` 增加 `image_category_id`、`image_favorite`、`image_note` 与 `documents_user_image_index`；迁移 `0006_image_library` 已生成并应用。
- **服务/API：** `lib/images/service.ts` 按用户隔离列出图片、创建分类、更新分类/收藏/备注；新增 `GET /api/images`、`POST /api/images/categories`、`PATCH /api/images/[imageId]`，均校验会话并返回 `private, no-store`。
- **界面：** `components/workspace/images-view.tsx` 实现瀑布流、分类筛选、搜索、排序、上传、大图预览与信息面板；图片库路由使用通栏宽屏布局，移动端隐藏侧栏并调整工具栏；沿用既有设计令牌与浮岛导航。
- **验证：** `pnpm test`（46/46）、ESLint、TypeScript 与 `pnpm build` 通过；新增 `tests/image-library.test.mjs` 覆盖 schema、迁移、服务、API 与界面契约。

### T09 完成记录

- **版本历史：** 新增 `GET /api/documents/[documentId]/versions` 与 `POST /api/documents/[documentId]/versions/[versionId]/restore`；预览页展示版本列表、当前版本标记、历史版本查看与恢复。恢复时会读取历史对象字节并写入新的 Kodo 对象 key，插入新的版本记录并更新当前版本与搜索索引，不修改旧版本对象。
- **回收站：** 软删除的文档与文件夹进入回收站，默认保留 30 天；`GET /api/trash` 列出条目并清理到期条目，支持按条目恢复（文件夹恢复子树）和永久删除（需二次确认，删除前将 Kodo 对象 key 写入 `storage_cleanup_queue`）。新增主导航“回收站”页面。
- **搜索：** `GET /api/search?q=` 支持文件名/文件夹名搜索与 Markdown 正文搜索；全文索引使用 FTS5 `trigram`，通过触发器随 `markdown_search` 同步。查询长度 ≥3 使用 FTS，<3 回退到 `instr` 子串扫描；中文无空格文本按三元组子串匹配，未引入额外分词词典。
- **迁移：** 新增自定义迁移 `drizzle/0003_markdown_fts.sql`，已执行 `pnpm db:migrate`。
- **测试：** 新增 `tests/trash-search.test.mjs` 与 `tests/e2e/trash-search.spec.ts`，覆盖匿名拒绝、版本恢复保留历史、正文搜索、回收站恢复/永久删除与文件夹子树。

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

### T10 完成记录

- **双机验收：** 新增 `tests/e2e/delivery.spec.ts`，使用两个独立浏览器上下文与同一远端 Turso/Kodo 验证电脑 A 上传 PDF/图片/Markdown、电脑 B 刷新预览下载、电脑 B 编辑生成 v2、电脑 A 看到新版本，以及电脑 A 旧版本保存返回 409 且不覆盖远端内容。
- **可靠性与安全：** 新增 `tests/delivery.test.mjs`，检查上传/预览/下载/编辑/版本/回收站/搜索/元数据 API 均校验 Session，Git 忽略 `.env*` 且模板不含真实密钥，错误提示不泄露配置。
- **布局：** 新增 `tests/e2e/responsive.spec.ts`，在 1440×900 与 390×844 检查工作区与登录页无水平溢出；Playwright 默认超时提高到 90 秒并稳定搜索交互等待。
- **导出与备份：** 编辑器新增“导出 Markdown”；下载接口用于原文件/当前版本导出；[docs/DELIVERY.md](DELIVERY.md) 记录 Turso 备份/恢复、Kodo 对象一致性与清理队列处理。
- **凭证与交付：** 记录 `NEXTAUTH_SECRET`、管理员密码、Turso Token、七牛 AK/SK 轮换与恢复顺序，以及真实第二台电脑人工复核清单。

## 已验证的质量门禁

本次 T10 与 UI 组件库迁移实际通过：

```text
pnpm lint
pnpm typecheck
pnpm test       # 38/38
pnpm test:e2e   # 21 passed
pnpm build
```

覆盖：双独立会话上传/预览/下载/编辑/409 冲突、1440px 与 390px 无水平溢出、匿名 API 401、受保护 API 统一鉴权、Git 忽略密钥、错误提示与交付文档检查，以及 Tailwind/shadcn 组件渲染与交互回归。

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
3. 当前交付事项、前置条件与可执行命令（含真实双机人工复核）；
4. 已验证的命令和结果；
5. 任何明确的阻塞原因及需要用户提供的非敏感确认。

> 不在本文件记录 Token、密码、私钥、数据库 URL 的真实值，或任何可复用的 Session/Cookie 内容。
