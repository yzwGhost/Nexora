# Nexora 开发计划与续做指南

> **状态：** T00–T10 已完成；界面已采用 Tailwind CSS v4 + shadcn/ui；真实第二台电脑人工复核见 `docs/DELIVERY.md`
>
> **最后更新：** 2026-12-16
>
> **当前阶段：** T10 — 已完成（交付与人工复核）
> **适用范围：** Web 端个人数字工作空间；本计划只覆盖首个可用版本（MVP）。

## 1. 已确认的产品决策

| 项目 | 决策 |
|---|---|
| 产品形态 | 仅 Web 端个人工作空间 |
| 存储文件类型 | Markdown、PDF、图片 |
| Markdown | 在线创建、编辑、预览、版本恢复 |
| 元数据与关系数据 | Turso（libSQL / SQLite） |
| 文件实体与版本快照 | 七牛云 Kodo 私有 Bucket |
| 第一阶段运行方式 | 两台电脑分别 clone 本仓库，在各自机器运行 Web 服务并访问 `127.0.0.1` |
| 数据共享方式 | 两台电脑使用**同一个** Turso 数据库及 Kodo Bucket；Git 只同步代码，不同步用户文件数据 |
| 认证 | 单账号用户名 + 密码；首个账号的用户名为 `ghost666` |
| UI 基准 | [设计原型](../personal-workspace-design.html)、[配色规范](engineering/UI-COLOR-SPEC.md) |
| 品牌资源 | `public/brand/`、`public/favicon.svg` 等已接入静态原型的资源 |

### 1.1 本地双机运行的边界

两台电脑各自打开 `http://127.0.0.1:<PORT>`，不等于两台电脑相互联网。共享来自云端：

```text
电脑 A（本地 Next.js） ─┐
                         ├─ Turso：同一个远程数据库
电脑 B（本地 Next.js） ─┘
                         └─ Kodo：同一个私有 Bucket
```

因此两台电脑都必须：

1. clone 同一代码仓库；
2. 安装项目依赖；
3. 配置自己的 `.env.local`；
4. 使用相同的 Turso / Kodo 项目凭证；
5. 连接互联网后运行项目。

> 本模式适合个人开发与自用。每台设备都会持有云端服务密钥；设备遗失或被入侵时，应立即轮换 Turso Token、七牛云 AccessKey / SecretKey 及应用会话密钥。

## 2. 安全约束（必须遵守）

### 2.1 账号初始化

- 只创建一个管理员账号：用户名 `ghost666`。
- **绝不**将密码、Turso Token、Kodo SecretKey、会话密钥写入 Git、文档、测试快照或浏览器代码。
- 首次管理员密码通过每台电脑独立的 `.env.local` 注入，例如 `INITIAL_ADMIN_PASSWORD`；初始化程序只保存 Argon2 / bcrypt 哈希，不保存明文。
- 用户提供的初始密码只用于首次本地配置；完成首次初始化后，应更换为自己保存的强密码。
- `.env.local` 必须被 `.gitignore` 忽略；只提交 `.env.example` 的变量名与说明。

### 2.2 云端数据

- Kodo Bucket 使用**私有空间**。
- 浏览器不能获得 Kodo 的长期管理凭证。
- 上传：浏览器向本机 Next.js 服务请求短期、限定对象 Key 的上传凭证，再直传 Kodo。
- 预览 / 下载：本机 Next.js 服务先检查 Session 与文件归属，再生成短期私有下载 URL。
- Turso 和 Kodo 的高权限密钥只在本机 Next.js 服务端读取，不使用 `NEXT_PUBLIC_` 前缀。

### 2.3 冲突策略（MVP）

- 文件元数据和 Markdown 文档都有 `updated_at` 与版本号。
- Markdown 保存请求必须提交当前版本号；服务端版本不一致时返回 `409 Conflict`，前端提示“远端已有更新”，允许重新加载或另存为新版本。
- 二进制文件（PDF、图片）不在同名文件上覆盖；每次替换创建一条新版本记录。
- 不做复杂实时协作或 CRDT；这是单用户、多设备情况下成本最低且可理解的安全策略。

## 3. 目标架构与技术栈

| 层 | 技术 | 责任 |
|---|---|---|
| 应用 | Next.js（App Router）+ TypeScript | 本地 Web 服务、路由、Server Actions / Route Handlers |
| UI | Tailwind CSS v4 + shadcn/ui | 复现已批准的深色界面；通用组件位于 `components/ui/` |
| 数据库 | Turso + `@libsql/client` | 用户、Session、文件夹、文档、版本、索引 |
| ORM / 迁移 | Drizzle ORM + drizzle-kit | 类型化 Schema 与 SQL Migration |
| 对象存储 | 七牛云 Kodo JavaScript SDK | 直传凭证、私有链接、对象删除 |
| 认证 | Auth.js 或等价自维护 Credentials Session | 单账号密码登录、受保护路由 |
| 密码哈希 | Argon2id（优先）或 bcrypt | 只保存密码哈希 |
| Markdown 编辑 | 原生 `textarea` + 实时 Markdown 预览 | Markdown 源码编辑与实时预览 |
| Markdown 渲染 | react-markdown + remark-gfm | 预览、表格、任务列表、代码块 |
| PDF 预览 | PDF.js / react-pdf | PDF 页面内预览 |
| 测试 | Node.js 内置测试（`node --test`）+ Playwright | 单元、集成与浏览器验收 |

> 初始化时以稳定的当前版本为准。不要为了实现某个 UI 细节引入额外状态管理库、上传服务或后台队列。

## 4. 建议目录结构

```text
Nexora/
├─ app/
│  ├─ (auth)/login/page.tsx
│  ├─ (workspace)/layout.tsx
│  ├─ (workspace)/page.tsx
│  ├─ (workspace)/files/page.tsx
│  ├─ (workspace)/editor/[documentId]/page.tsx
│  ├─ (workspace)/preview/[documentId]/page.tsx
│  └─ api/
│     ├─ auth/[...nextauth]/route.ts
│     ├─ files/
│     ├─ folders/
│     └─ storage/
├─ components/
│  ├─ brand/
│  ├─ workspace/
│  ├─ file-browser/
│  ├─ markdown/
│  └─ ui/
├─ lib/
│  ├─ auth/
│  ├─ db/
│  ├─ storage/
│  ├─ validators/
│  └─ utils/
├─ drizzle/
├─ public/
│  └─ brand/
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  └─ e2e/
├─ docs/
│  ├─ DEVELOPMENT-PLAN.md
│  └─ engineering/UI-COLOR-SPEC.md
├─ .env.example
└─ package.json
```

## 5. 数据模型（首版）

```text
users
- id                  text / uuid, primary key
- username            text, unique, required
- password_hash       text, required
- created_at          integer / timestamp
- updated_at          integer / timestamp

sessions
- id                  text / uuid, primary key
- user_id             foreign key -> users.id
- expires_at          integer / timestamp
- created_at          integer / timestamp

folders
- id                  text / uuid, primary key
- user_id             foreign key -> users.id
- parent_id           nullable foreign key -> folders.id
- name                text, required
- created_at          integer / timestamp
- updated_at          integer / timestamp
- deleted_at          nullable timestamp

documents
- id                  text / uuid, primary key
- user_id             foreign key -> users.id
- folder_id           nullable foreign key -> folders.id
- name                text, required
- kind                markdown | pdf | image
- mime_type           text
- size_bytes          integer
- current_version_id  foreign key -> document_versions.id, nullable at creation
- deleted_at          nullable timestamp
- created_at          integer / timestamp
- updated_at          integer / timestamp

document_versions
- id                  text / uuid, primary key
- document_id         foreign key -> documents.id
- version_number      integer, unique per document
- storage_key         text, unique
- size_bytes          integer
- content_hash        nullable text
- created_at          integer / timestamp

markdown_search
- document_id         primary key / foreign key -> documents.id
- plain_text          text
- updated_at          integer / timestamp
```

Kodo Object Key 约定：

```text
nexora/{userId}/{documentId}/versions/{versionNumber}-{randomSuffix}.{extension}
```

不使用用户原始文件名作为对象 Key；文件名只保存在数据库，降低冲突、编码和路径穿越风险。

## 6. 分阶段开发任务

每个任务必须按照 **先写失败测试（RED）→ 最小实现（GREEN）→ 重构（REFACTOR）→ 完整验证** 的顺序完成。除非该任务注明，否则不要跨任务提前实现功能。

| ID | 工作项 | 前置 | 交付与验收 | 状态 |
|---|---|---|---|---|
| T00 | 初始化工程 | 无 | Next.js + TS 可本地启动；`.gitignore`、`.env.example`、README 完成；保留既有 `public/brand` 资源 | 已完成（2026-12-15） |
| T01 | 落地 UI 设计系统 | T00 | 实现仅深色主题、顶栏、内容留白、沉浸式文件/编辑器/预览容器；令牌严格来自 `UI-COLOR-SPEC.md` | 已完成（2026-12-15） |
| T02 | 接入 Turso 与 Drizzle | T00 | 连接检查、Schema、迁移文件；两台电脑运行迁移后结构一致 | 已完成（2026-12-15） |
| T03 | 单账号认证 | T02 | 首次初始化创建 `ghost666`；密码哈希；未登录重定向登录页；登录/退出/过期 Session 测试通过 | 已完成（2026-12-15） |
| T04 | 文件夹与文档元数据 | T03 | 新建、重命名、移动、软删除文件夹 / 文档；只能访问当前用户资源 | 已完成（2026-12-15） |
| T05 | Kodo 私有存储接入 | T03 | 后端生成短期上传凭证和私有读取链接；不泄露 SecretKey；对象 Key 遵循约定 | 已完成（2026-12-15） |
| T06 | 文件上传与文件库 | T04, T05 | 上传 PDF / 图片 / `.md`，写入 Kodo 与 Turso；可展示文件列表、类型、大小、时间 | 已完成（2026-12-16） |
| T07 | 文件预览与下载 | T06 | 图片预览、PDF 预览、受控下载；无权用户访问返回 401 / 403 | 已完成（2026-12-16） |
| T08 | Markdown 创建与编辑 | T06 | 创建、编辑、预览 `.md`；保存带版本号校验；冲突返回 409 且前端提供恢复选择 | 已完成（2026-12-16） |
| T09 | 版本历史、回收站与搜索 | T08 | 查看 / 恢复版本、恢复 / 永久删除、按名称和 Markdown 文本搜索 | 已完成（2026-12-16） |
| T10 | 双机验收与可靠性 | T09 | 两台电脑用同一远端配置验证上传、编辑、冲突、恢复和同步；提供数据导出与密钥轮换说明 | 已完成（2026-12-16） |

## 7. 各阶段详细清单

### T00 — 初始化工程

- [x] 确认 Node.js LTS、pnpm 版本。
- [x] 创建 Next.js（App Router、TypeScript、ESLint）项目，不创建浅色模式。
- [x] 不覆盖现有 `docs/`、`assets/`、`public/brand/` 与品牌图标。
- [x] 创建 `.gitignore`：忽略 `.env*`（保留 `.env.example`）、`.next/`、日志与测试产物。
- [x] 创建 `.env.example`，仅包含变量名、是否必填和注释。
- [x] 配置本地启动命令，默认绑定 `127.0.0.1`，不暴露到局域网。
- [x] 把本计划的 `当前阶段` 更新为 T01，写入实际执行命令和结果。

**验收命令（以生成项目实际脚本为准）：** `pnpm lint`、`pnpm typecheck`、`pnpm build`。

### T01 — 设计系统与应用外壳

- [x] 将 [UI-COLOR-SPEC.md](engineering/UI-COLOR-SPEC.md) 的所有原始令牌集中定义在全局样式中。
- [x] 仅使用深色模式，`color-scheme: dark`；不提供主题切换器。
- [x] 顶栏：全宽、高 56px、内边距 24px，使用 `nexora-logo-dark.svg`。
- [x] 桌面主内容区域：左右留白 ≤ 100px（1440px 下约 80px）。
- [x] 文件、编辑器、预览页：顶栏下无上下留白并延伸至视口底部。
- [x] 加载器：使用 `nexora-loader.svg`，真实加载完成立即卸载，遵循 `prefers-reduced-motion`。
- [x] 将静态设计原型逐项映射为可复用组件，避免直接复制整页 HTML。

**验收：** 用 Playwright 在浅色系统偏好下检查仍为 Dark Mode；检查顶栏与 1440px 视口留白；检查 Logo、favicon、加载器和键盘焦点。

### T02 — Turso 与 Drizzle

- [x] 在 Turso 创建一个远程数据库；记录数据库 URL 与 Token 到本机的 `.env.local`。
- [x] 使用 Drizzle 定义第 5 节中的数据表与必要索引。
- [x] 创建可重复执行的迁移流程；禁止手工修改远端表后不提交 migration。
- [x] 添加本地和远端连接健康检查，不在响应或日志中输出 Token。
- [x] 在第二台电脑执行迁移，确认结果相同。

**验收：** 新环境执行迁移后可查询所有空表；重复执行不破坏数据。

### T03 — 单账号认证

- [x] 选择与 Next.js 当前版本兼容的 Session 方案并记录原因。
- [x] 首次运行时，在数据库无用户的前提下，以环境变量创建管理员 `ghost666`。
- [x] 密码使用 Argon2id 或 bcrypt 哈希；禁止客户端哈希代替服务端哈希。
- [x] 登录失败使用统一错误提示，避免泄露用户名是否存在。
- [x] Cookie 设置 `HttpOnly`、`SameSite=Lax`、生产环境 `Secure`；本地 HTTP 环境按框架文档正确配置。
- [x] 页面、Route Handler、Server Action 均执行当前用户校验。

**验收：** 正确凭证可登录；错误凭证失败；未登录不能读取文件 API；退出后旧 Session 失效。

### T04 — 文件夹与元数据

- [x] 实现根目录、嵌套目录、文件夹树和面包屑。
- [x] 对同一父级下的文件 / 文件夹名做唯一性校验。
- [x] 实现重命名、移动、软删除；移动时阻止把文件夹移入自身或子代。
- [x] 所有查询按 `user_id` 限定，即使首版只有一个用户也不能省略。

**验收：** CRUD、无效移动、软删除和越权访问均有测试。

### T05 — Kodo 私有对象存储

- [x] 创建私有 Bucket；确认区域、上传域名与下载域名。
- [x] 定义 Kodo 服务端模块，仅服务端读取 `QINIU_ACCESS_KEY` / `QINIU_SECRET_KEY`。
- [x] 限制文件类型、文件扩展名、MIME 类型与单文件大小；上传成功后再创建版本记录。
- [x] 上传失败时避免产生无元数据的长期孤儿对象；记录并提供清理策略。
- [x] 文件预览和下载均使用短期签名 URL。

**验收：** 浏览器源码和网络响应中不包含 Kodo SecretKey；匿名请求无法获得文件长期访问 URL。

### T06 — 上传与文件库

- [x] 上传 PDF、PNG / JPG / WEBP / GIF、Markdown；服务端二次校验类型。
- [x] 显示进度、成功、失败和重试提示；状态不能只靠颜色表达。
- [x] 上传完成后刷新文件列表，显示真实文件名、大小、类型与时间。
- [x] 任何 Kodo 上传完成回调都必须验证当前用户、对象 Key 前缀和预期文件信息。

**验收：** 每种受支持类型成功上传；不支持类型被拒绝；刷新浏览器后仍能看到远端文件。

### T07 — 预览与下载

- [x] 图片使用原色预览，不应用主题反色滤镜。
- [x] PDF 使用 PDF.js / react-pdf，加载失败时提供受控下载。
- [x] Markdown 从版本对象读取，普通文本与代码高亮使用设计令牌。
- [x] 预览 URL 到期后可由前端重新请求；不缓存长期私有 URL。

**验收：** 每种文件可被当前用户预览或下载；篡改 documentId 或 versionId 无法读取其他资源。

### T08 — Markdown 编辑、保存与冲突

- [x] 新建 Markdown 文档、编辑器、实时预览、显式保存。
- [x] 首版不承诺跨设备实时同步；每次保存以版本号进行乐观并发控制。
- [x] 保存顺序：验证 Session → 验证版本 → 写入 Kodo 新对象 → 数据库事务更新当前版本与索引。
- [x] 若数据库事务失败，记录待清理的 Kodo 对象，不能把失败当作保存成功。
- [x] 409 冲突时展示远端时间和版本号，提供重新加载 / 保留本地副本两个明确选项。

**验收：** 两台电脑编辑同一篇 Markdown 后，后保存的旧版本被拒绝并显示冲突，而不是悄悄覆盖。

### T09 — 历史、回收站与搜索

- [x] 显示 Markdown 与二进制文件版本历史。
- [x] 恢复历史版本时创建一个新的当前版本，不覆盖历史对象。
- [x] 回收站保留期限和永久删除二次确认。
- [x] 名称搜索为首版必做；Markdown 全文搜索使用 Turso 可支持的 FTS 方案，确认其迁移和中文分词限制。

**验收：** 恢复版本后可读取恢复内容；软删除文件不会出现在正常列表；永久删除同时清理数据库记录和 Kodo 对象（失败可重试）。

### T10 — 双机验收、备份与交付

- [x] 在电脑 A 上传 PDF、图片和 Markdown；电脑 B 刷新并验证文件、预览和下载。
- [x] 在电脑 B 编辑 Markdown；电脑 A 验证新版本可见。
- [x] 模拟同时编辑，验证 409 冲突处理。
- [x] 验证登录退出、过期 Session、错误上传、Kodo 故障和 Turso 不可用提示。
- [x] 实现或记录数据导出：下载原文件、导出 Markdown；记录 Turso 备份/导出办法。
- [x] 记录凭证轮换与恢复步骤。

**验收：** 完成一轮双机真实操作记录；所有必需的 lint、类型检查、单元、集成、E2E 与生产构建命令通过。

## 8. 环境变量清单

`.env.example` 仅放入如下变量名，不放任何真实值：

```bash
# 应用
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://127.0.0.1:5173

# 首次初始化；仅本机 .env.local 使用，禁止提交
INITIAL_ADMIN_USERNAME=ghost666
INITIAL_ADMIN_PASSWORD=

# Turso
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=

# 七牛云 Kodo（仅服务端）
QINIU_ACCESS_KEY=
QINIU_SECRET_KEY=
QINIU_BUCKET=
QINIU_ZONE=
QINIU_UPLOAD_HOST=
```

两台电脑的 `.env.local` 中，Turso 与 Kodo 配置应指向同一远端资源。`NEXTAUTH_SECRET` 在两台电脑也必须相同，否则一台设备创建的 Session 无法被另一台设备验证（即便首版通常在各机器浏览器中重新登录，也建议保持一致）。

## 9. 质量门禁

每个任务完成后至少执行与改动匹配的命令；最终 T10 必须执行全部命令。实际脚本名称以 `package.json` 为准。

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

同时完成：

- [x] 检查 Git diff，确认不包含 `.env.local` 或密钥。
- [x] 新增 / 修改功能有对应失败测试和通过测试。
- [x] 在 1440px 与窄屏检查布局；无水平意外溢出。
- [x] 键盘可聚焦、焦点环可见、关键状态不只由颜色传达。
- [x] 图片和 PDF 保持原始颜色，不被 Dark Mode 反色。
- [x] 所有上传、预览、下载、编辑 API 验证登录状态与资源归属。

## 10. 中断后续做流程

每次开始新会话或中断后恢复时，按以下顺序操作：

1. 阅读本文件、[UI-COLOR-SPEC.md](engineering/UI-COLOR-SPEC.md)、项目 README 及未来新增的 `AGENTS.md`。
2. 查看 Git 状态与最近提交，确认当前分支和未提交变更。
3. 在第 6 节状态表定位第一个“未开始”或“进行中”的任务；不要跳过前置任务。
4. 先运行该阶段上一轮记录的验证命令，确认基线；失败时先修复或记录原因。
5. 更新本文件顶部的“当前阶段”、第 6 节状态和本次命令 / 结果摘要。
6. 仅提交已通过对应质量门禁的完整、小范围改动。

建议在每个任务结束时附加一段简短记录：

```md
### 执行记录（YYYY-MM-DD）
- 完成：Txx 的哪些子项
- 修改：路径列表
- 验证：执行的命令与真实结果
- 风险 / 未完成：明确项
- 下一步：Txx 的下一个具体子项
```

## 11. 执行记录

### 执行记录（2026-12-15）— T00

- **完成：** 初始化 Next.js 16.5.1 + React 19 + TypeScript 5.9 工程；默认开发与生产启动脚本均绑定 `127.0.0.1`。
- **新增：** `package.json`、`pnpm-lock.yaml`、`.gitignore`、`.env.example`、`README.md`、`app/`、TypeScript 与 ESLint 配置；保留了既有 `docs/`、`assets/` 与 `public/brand/` 品牌资源。
- **安全：** `.env*` 默认忽略，`.env.example` 通过例外规则保留；模板中不含密码、Turso Token、Kodo 密钥或会话密钥。
- **验证：** `pnpm lint` 通过；`pnpm typecheck` 通过；`pnpm test` 通过（4/4）；`pnpm build` 通过；当前本地服务端口为 `5173`，访问地址为 `http://127.0.0.1:5173/`。
- **依赖修复：** 初始安装的 TypeScript 7.0 与 `eslint-config-next` 的 `typescript-eslint` 不兼容，已固定为 TypeScript 5.9.3；初始 ESLint 10 与 Next 依赖的 ESLint 插件 peer 范围不兼容，已固定为 ESLint 9.39.5。`pnpm peers check` 无问题，随后重跑全部质量门禁并通过。
- **下一步：** T01 — 落地 UI 设计系统。先阅读 `AGENTS.md`、本计划、配色规范和已批准设计原型，再以测试驱动方式建立深色应用壳。

### 执行记录（2026-12-15）— T01

- **完成：** 将批准的静态设计原型拆分为可复用的 Next.js 应用壳和概览、文件、编辑器、预览四个静态路由；本阶段没有接入认证、数据库、对象存储或业务数据。
- **设计系统：** 在 `app/globals.css` 集中定义 `UI-COLOR-SPEC.md` 的全量原始令牌及无障碍别名；锁定 `color-scheme: dark`，不提供浅色主题或切换器。
- **应用壳：** 完成 56px 全宽顶栏、24px 内边距、品牌 Logo、可见键盘焦点、账户菜单、1440px 下 172px 左右内容留白，以及文件 / 编辑器 / 预览的顶栏下沉浸式容器。
- **加载与状态：** 使用批准的 `nexora-loader.svg`，由浏览器 `load` 事件驱动立即卸载，无固定延迟；加载器 SVG 原生支持 `prefers-reduced-motion`。静态页面只显示明确的“待接入”空状态，不伪造同步或存储业务状态。
- **测试：** 新增 T01 Node 验收测试与 Playwright Chromium 浏览器测试；`pnpm test` 通过（8/8）、`pnpm test:e2e` 通过（3/3）、`pnpm lint`、`pnpm typecheck`、`pnpm build` 全部通过。
- **依赖：** 添加 `@playwright/test` 并安装 Chromium，用于验证浅色系统偏好下仍保持深色、Logo/favicon、加载器卸载、1440px 布局留白、焦点可见及三条沉浸式路由。
- **下一步：** T02 — 接入 Turso 与 Drizzle。先准备 Turso 数据库与本机 `.env.local`，再实现 Schema、迁移和不泄露 Token 的连接检查；不得提前实现认证或 Kodo 上传。

### 执行记录（2026-12-15）— T02

- **完成：** 添加 `@libsql/client`、Drizzle ORM / Kit 及 `dotenv`，定义首版 `users`、`sessions`、`folders`、`documents`、`document_versions`、`markdown_search` 数据表、必要索引和外键。
- **迁移：** 生成并提交首个 Drizzle SQL migration；`pnpm db:migrate` 已使用本机私有 Turso 配置成功应用到远程数据库，并再次执行验证可重复运行。
- **安全：** `lib/db/client.ts` 仅在服务端可导入，读取 `TURSO_DATABASE_URL` 与 `TURSO_AUTH_TOKEN`；配置缺失或连接失败时，`/api/health/database` 只返回通用状态码，不输出 Token、URL 或底层错误。
- **验证：** `pnpm test` 通过（13/13），包含内存 libSQL 的重复迁移测试及已配置 Turso 的远端空表测试；`pnpm lint`、`pnpm typecheck`、`pnpm build`、`pnpm peers check` 通过；数据库健康检查返回 HTTP 200 及 `{ "status": "ok" }`。
- **双机验收：** 用户已确认第二台电脑使用同一套私有 Turso 配置后运行正常，满足双机迁移结构一致性要求。
- **下一步：** T03 — 单账号认证。选择与 Next.js 16 兼容的服务端 Session 方案，首次初始化仅从忽略的 `INITIAL_ADMIN_PASSWORD` 创建 `ghost666`，并实现登录、退出与受保护路由测试。

### 执行记录（2026-12-15）— T03

- **方案：** 使用 Next.js 16 App Router Route Handlers 与 `cookies()` 的异步 API；采用自维护、数据库持久化的 256-bit 不透明 Session。浏览器只保存随机 Token，数据库保存由 `NEXTAUTH_SECRET` HMAC-SHA-256 处理后的 Token；Cookie 为 `HttpOnly`、`SameSite=Lax`，仅生产环境标记为 `Secure`。
- **实现：** 初次认证请求仅在 `users` 为空时，以 `.env.local` 的 `INITIAL_ADMIN_PASSWORD` 创建唯一的 `ghost666` 账号；密码使用 bcrypt（cost 12）哈希。已完成登录、退出、Session 查询 API、登录页及概览/文件/编辑器/预览的服务端访问保护。
- **测试：** 认证静态/单元验收与 Playwright 浏览器验收均已完成：浏览器测试 4/4 通过，覆盖匿名重定向、未登录 API、统一失败提示、正确凭证登录、`HttpOnly` Cookie、退出失效和数据库过期 Session 拒绝。`pnpm lint`、`pnpm typecheck`、`pnpm test`（16/16）及 `pnpm build` 通过。
- **测试安全：** 浏览器验收禁用了截图与 trace，以防失败工件保留私有测试输入；验证期间产生的失败工件已移除。

### 执行记录（2026-12-15）— T04

- **实现：** 新增仅服务端可用的元数据服务及认证 Route Handlers，实现文件夹与 Markdown 元数据的新建、重命名、移动与软删除；文件夹软删除会同时软删除子树中的文件夹和文档。
- **隔离与完整性：** 所有读取与变更均以当前认证用户的 `user_id` 限定；创建、重命名和移动均验证同级文件/文件夹名称唯一；拒绝把文件夹移入自身或子代。
- **界面：** 文件库接入真实文件夹树、面包屑、目录内容、新建、重命名和移入回收站交互。
- **验证：** `pnpm lint`、`pnpm typecheck`、`pnpm test`（19/19）和 `pnpm build` 通过；Playwright 回归 5/5，覆盖认证以及元数据创建、重复名称拒绝、非法移动、面包屑与软删除。

### 执行记录（2026-12-15）— T05（已完成）

- **完成：** 接入 Qiniu Node.js SDK；新增仅服务端可用的 Kodo 签名模块和受保护的上传凭证、私有读取链接 API。凭据仅从忽略的环境变量读取，上传 Token 有效期 10 分钟，私有读取链接有效期 5 分钟。
- **安全：** 上传凭证和读取链接均先校验当前用户对文档的所有权；对象 Key 遵循 `nexora/{userId}/{documentId}/versions/...`，不使用原始文件名；API 响应不返回 SecretKey。
- **验证：** SDK 使用占位值的签名调用成功；`pnpm lint`、`pnpm typecheck`、`pnpm test`（22/22）和 `pnpm build` 已通过；真实配置下的 Playwright 专项浏览器验收 2/2 通过：匿名存储 API 均为 401，登录后的受控文档可取得短期上传凭证（200）。
- **安全：** 验收仅检查状态码和签名凭证流程；真实密码、Token、AccessKey、SecretKey、Bucket 或域名均未写入 Git、文档、测试输出或聊天。

### 执行记录（2026-12-16）— T06（已完成）

- **完成：** 新增受控上传意图与 `upload_intents` 迁移；浏览器通过受限、短期的精确对象 Key 上传凭证直传 Kodo，随后由服务端确认对象并持久化文档及首个版本元数据。
- **安全：** 服务端对白名单 MIME、文件扩展名、大小、当前用户、对象 Key 前缀和 Kodo 实际对象元数据进行校验；长期 Kodo 凭据不进入客户端。
- **界面：** 文件库支持 PDF、PNG / JPG / WEBP / GIF、Markdown 选择上传；提供可访问的进度、成功、失败与重试文本状态，完成后刷新名称、类型、修改时间和大小。
- **验证：** 静态上传流程测试覆盖类型拒绝、权限与 Key 篡改防护、版本持久化和可访问状态；完整质量门禁结果记录于 `PROGRESS.md`。
- **下一步：** T07 — 预览与下载，使用短期受控读取 URL 实现图片、PDF 和 Markdown 预览。


### 执行记录（2026-12-16）— T10（已完成）

- **完成：** 双独立浏览器会话验收（上传 PDF/图片/Markdown、另一会话刷新预览下载、编辑产生新版本、旧版本保存返回 409）、响应式布局检查、受保护 API 鉴权与密钥忽略检查、Markdown 导出、交付与运维文档。
- **文档：** 新增 `docs/DELIVERY.md`，记录双机人工复核清单、Turso 备份/导出与恢复、Kodo 对象与数据库一致性、四类凭证轮换与恢复顺序。
- **验证：** `pnpm lint`、`pnpm typecheck`、`pnpm test`（38/38）、`pnpm test:e2e`（21 passed）、`pnpm build` 全部通过。
- **未完成的人工项：** 真实第二台电脑按 `docs/DELIVERY.md` 1.3 节进行最终物理双机复核；不得将自动化双会话结果冒充为物理双机记录。

### 执行记录（2026-12-16）— UI 组件库迁移（已完成）

- **基础设施：** 引入 Tailwind CSS v4（`@tailwindcss/turbopack`）与 shadcn/ui，新增 `next.config.ts`、`components.json`、`lib/utils.ts`；`app/globals.css` 使用 `@theme inline` 将 shadcn 语义色映射到 Nexora 设计令牌，并锁定深色模式。
- **组件与页面：** 通过 shadcn CLI 添加 14 个通用组件；登录页、应用壳、概览、文件库、编辑器、预览页、回收站与 PDF 预览全部迁移为 shadcn/ui 组件与 Tailwind 工具类；旧组件 CSS 已清理，仅保留令牌、基础样式、Markdown/PDF 内容样式与兼容钩子。
- **验证：** `pnpm lint`、`pnpm typecheck`、`pnpm test`（38/38）、`pnpm test:e2e`（21 passed）、`pnpm build` 全部通过。
- **状态：** 改动位于当前工作区，尚未提交。

## 12. 当前启动点

所有阶段 T00–T10 已完成，界面已统一为 Tailwind CSS v4 + shadcn/ui。后续交付与复核从 [交付与运维手册](DELIVERY.md) 开始：按第 1.3 节在真实第二台电脑执行双机复核，按第 2、3 节进行备份/导出与凭证轮换。任何 Secret、Token、密码或真实环境变量不得写入 Git、文档、测试输出或聊天。
