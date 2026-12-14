# Nexora V1.0 Fullstack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 按已批准方案 C 交付单账号多设备私有 Web 数字工作空间，P0 与 P1 全部验收后发布 V1.0。

**Architecture:** Next.js Node runtime 模块化单体；Turso 存 Markdown 与元数据，Kodo 私有对象存储保存二进制。服务端统一鉴权、事务、版本控制与额度保护；浏览器直传直读，客户端草稿与云端 CAS 防静默覆盖。

**Tech Stack:** Next.js App Router、React、TypeScript strict、pnpm、Tailwind、shadcn/ui、Lucide、TanStack Query、Zustand（仅 UI）、IndexedDB、CodeMirror 6、Milkdown 候选、Drizzle + libSQL、七牛 SDK、Zod、Vitest、Playwright、PDF.js、KaTeX、Mermaid。Node 22 LTS 为候选基线，T00 验证后锁定精确版本与 lockfile；不使用未经验证的版本号。

**Spec:** `docs/superpowers/specs/2026-12-14-nexora-design.md`、同目录 `nexora-approved-ui.png`；UI 子计划 `docs/superpowers/plans/2026-12-14-nexora-ui.md` 作为页面验收参考；`docs/engineering/API-contract.md`、`schema-reference.sql` 是本计划的接口与逻辑 schema 补充。全栈计划负责执行顺序，UI 子计划不作为另一套并行工程或重复初始化任务。

## Global Constraints

- 仅 Web、单账号，无公开注册/分享、会员、多用户协作、CRDT、AI/向量库或 Office 在线编辑。P2 不提前实现。
- 仅 Dark Mode；全宽 56px 顶栏（水平内边距 24px）；顶部 Tab：工作台、文件、文档、素材、知识库；禁止全局左侧导航。主体≥1440px 每侧 `clamp(150px, 10vw, 200px)`，1024–1439px 48px，768–1023px 24px，更窄16px；局部目录树240px、主体不足800px用抽屉。阅读正文760px，编辑宽不足900px单面；头像 hover 120ms 打开/联合热区移出200ms关闭；容量仅头像与设置。令牌按规格5.2，禁用浅色闪屏。
- 文件名 NFC、大小写折叠、255 UTF-8 字节、目录深度32；UUID 不依赖路径；单文件默认100 MB（100,000,000 字节）、正文1 MiB、上传并发3/批200、页50/素材60。
- Kodo 9,000,000,000 字节应用预算，70/80/90%提示；Turso 目标4 GB；每日读估算200 MB（200,000,000字节）。上传 token 30分钟、短签5分钟/媒体15分钟；不公开 bucket、不降级 HTTP，不承诺硬性零费用。
- Cookie HttpOnly/Secure/SameSite=Lax/Path=/、30天绝对/7天空闲，touch 15分钟；登录5次/15分钟退避；数据库/存储密钥 server-only。
- 云端保存静止1.5秒、持续输入最长10秒；本地先存草稿；历史每5分钟有变化时快照、30个且90天内；GC 延迟24小时。未确认删除不释放物理用量。
- 私有 API no-store、错误 envelope/CSRF/参数化 SQL、禁止记录正文及密钥；不提交真实凭证。真实云操作需用户配置测试账户并允许产生的费用，默认本地 mock，不擅自创建收费资源或生产部署。
- 每任务红→绿→回归→独立 commit。先阅读 API 与 schema，后实现。任何 T00 外部阻断记录于 `docs/engineering/phase0-results.md`；依赖能力未验证不能标生产通过。禁止把 fixture 当生产数据。

## Review Focus

1. 两个设备争抢配额及上传 token 取消后迟到对象：T09/T10 保留预留并安全补偿。
2. 同一 revision 的文档并发、响应丢失后重复 mutation：T15/T16 保留双方稿件且只提交一次。
3. 删除历史版本引用的附件或复制共享对象：T12/T18 不删除仍被引用对象。
4. 恶意 Markdown/备份路径、过期签名、撤销会话：T04/T13/T17/T24/T25 不能跨授权读取或执行。
5. 窗口切换、系统浅色、头像联合热区与窄屏：T05/T06/T20 视觉/焦点/草稿不退化。

## 工作方式与仓库结构

将交付包根目录复制到空 Git 仓库或现有仓库（先检查已有文件）；没有仓库时 `git init`。实际代码仅在 Codex 执行阶段创建。目录用 src/app（Route Handlers / 页面）、src/components、src/features、src/server/{auth,services,repositories,storage,maintenance}、src/db、scripts、tests/{unit,integration,e2e,fixtures}。各路由按 API 表映射 `src/app/api/v1/<path>/route.ts`，`:id` 用 `[id]`，`:vid` 用 `[vid]`，`:jobId` 用 `[jobId]`；同一路径各 HTTP handler 同文件。各阶段先完成依赖任务，不开平行 schema 或 auth 实现。`src/features/workspace/contracts.ts` 是共享 DTO；`src/server/contracts.ts` 是服务端接口、Actor 和领域错误；不要重复类型。每个服务首参 `actor: Actor`（仅来自会话，`{ownerId,sessionId}`），测试夹具生成合法 actor，HTTP 不接收 actor。接口中各 Input/Output 类型按 API 对应行在 contracts 或该模块 `types.ts` 定义，Zod 推断类型；异步服务均返回 Promise，以下接口简写 `→` 表示 Promise 结果。`db.transaction(fn)` 对外不暴露 driver 特有细节。预览、文件和文档 UI 通过 typed API client，不直接 import server。

**测试约定：** 任务中的测试片段是断言契约，`s` 为该任务创建的隔离测试 fixture（通过真实服务/HTTP 或浏览器运行，不能返回硬编码结果）；`r` 是调用真实被测函数的结果，`expect` 为 Vitest/Playwright。每个具名用例实现为独立 `it/test`，setup 说明提供的数据由 fixture seed。`pnpm test -- <file>` 固定脚本为 `vitest run`；`pnpm test:e2e -- <file>` 固定为 `playwright test`，支持多文件。先验证失败原因为功能缺失/断言失败，而非网络或无关 fixture；T00/T01 bootstrap 和外部探针用命令验收，不伪造 TDD。commit 前 `pnpm typecheck && pnpm lint`；每阶段运行 `pnpm test && pnpm test:e2e && pnpm build`。对外部服务分别记 `PASS/FAIL/BLOCKED` 及证据，禁止将 skipped 当 passed。下列测试数据名称是测试专用，不硬编码到生产。

## 里程碑与依赖

| 阶段 | 任务 | 独立交付门槛 |
|---|---|---|
| Phase 0 | T00–T02 | 工程工具链/本地 schema 和真实云探针报告 |
| Phase 1 | T03–T08 | 私人登录、最终壳、目录、工作台与基础 API |
| Phase 2 | T09–T14 | 文件直传、配额、预览、回收站、安全 GC |
| Phase 3 | T15–T18 | Markdown 创作、草稿、附件、版本 |
| Phase 4 | T19–T21 | 资产、标签、全局搜索、跨设备刷新 |
| Phase 5 | T22–T23 | 双链、模板、数学/流程图/PDF 与完整知识视图 |
| Phase 6 | T24–T29 | 备份/恢复、维护、质量、安全、部署验收 |

---
## Task T00: 技术可行性矩阵和云服务探针

**Files:** `scripts/probe/{turso,kodo,editor,hosting}.ts`；`docs/engineering/phase0-results.md`；`package.json、.env.example`

**Test:** `tests/integration/probe.spec.ts`

**Interfaces:** Produces: `ProbeResult={name,status:evidenceStatus,evidence,blocker?}`；命令 `pnpm probe:local`、`pnpm probe:cloud`

**Acceptance mapping:** AC-23

- [ ] **Step 1 — 建立探针最小环境与检查矩阵。** 先建立最小探针工具链；阅读官方文档和控制台。严格隔离测试库与 bucket、最大5MB小样、记录清理。不得自动购买域名/开通收费。失败 fallback: trigram→受限 LIKE；富文本不保真→源码只读提示；大 ZIP→分卷；宿主不合规→Node 容器候选；核心私有 HTTPS/事务/额度未通过则停止对应依赖生产上线。
- [ ] **Step 2 — 运行本地及经授权的真实探针。** Turso: 并发 CAS 只有1成功；真实 FK 拒绝孤儿、事务回滚、部分唯一索引、中文 trigram/LIKE、行读写计量、快照大小；Kodo: 私有匿名403、单 key token 不可覆盖/越权/超限、stat、删除重试、HTTPS/CORS/Range/disposition、正式域名有效、实际计费项；编辑器 GFM/未知语法 round-trip；宿主 Node runtime/Argon2/请求大小/跨区 RTT/条款；浏览器流式写出、缩略图。每项记录输入、响应脱敏、耗时、日期与实际控制台证据。
`expect(result.status).toBe('PASS')`（只在真实验证通过时）; 无凭证: `expect(result.status).toBe('BLOCKED')`。
- [ ] **Step 3 — 记录证据、版本决策、阻断和 fallback。** Run `pnpm probe:local`；有凭证及授权才 `pnpm probe:cloud`。要求本地命令退出0；云探针逐项状态如实记录。
- [ ] **Step 4 — 提交。** `git commit -m "chore: document phase zero feasibility"`（先仅 stage 本任务文件并审查）。

---

## Task T01: 工程基线、CI 与统一 DTO

**Files:** `package.json`；`pnpm-lock.yaml`；`tsconfig.json`；`next.config.ts`；`vitest.config.ts`；`playwright.config.ts`；`.github/workflows/ci.yml`；`src/features/workspace/contracts.ts`；`src/server/contracts.ts`；`src/lib/env.ts`；`.gitignore`；`src/app/layout.tsx`

**Test:** `tests/unit/env.test.ts`

**Interfaces:** Produces: `parseServerEnv(raw):ServerEnv`；共享 API DTO；`DomainError(code,status,details?)`；`Actor`；`pnpm dev/build/start/test/test:e2e/typecheck/lint`

**Acceptance mapping:** AC-01,AC-27

- [ ] **Step 1 — 编写失败测试 `tests/unit/env.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  无 TURSO_AUTH_TOKEN 的真实生产配置 `expect(()=>parseServerEnv(raw)).toThrow()`；HTTP APP_ORIGIN 生产拒绝；test mode 假 adapter 必须显式启用，production 拒绝；公共客户端 env schema 不含秘密。CI lint/typecheck/unit/build/e2e 均有独立退出码。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/unit/env.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** Node/pnpm 版本按 T00，严格 TS、锁文件、server-only 边界；Next App Router 不创建 demo 数据或公开后台，中文默认；配置校验运行时（构建可无生产秘密），测试 profile 与 production 物理隔离；Git 忽略 .env* 除 example。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/unit/env.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T01 工程基线、CI 与统一 DTO"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T02: 数据库迁移、约束与单账号初始化

**Files:** `src/db/{client,schema,migrate}.ts`；`drizzle.config.ts`；`drizzle/0000_initial.sql`；`scripts/{db-migrate,admin-bootstrap}.ts`

**Test:** `tests/integration/schema.test.ts`

**Interfaces:** Produces: `db.transaction<T>(fn):Promise<T>`；`migrate():Promise<void>`；`bootstrapAdmin(username,passwordHash):Promise<{ownerId,rootId,inboxId}>`

**Acceptance mapping:** AC-03,AC-04,AC-05

- [ ] **Step 1 — 编写失败测试 `tests/integration/schema.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  新空库两次迁移 `expect(await s.tableCount()).toBe(26)`；同级大小写重名拒绝；第二账号、第二根、孤儿 FK、负字节拒绝；`expect(await s.rootCount()).toBe(1)`；重复 bootstrap 不重置密码、不新增 Inbox；回滚事务后无残余 resource。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/schema.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 依 schema-reference.sql 转 Drizzle；执行真实 FK/事务探针并检查 migration 等价；根 UUID 固定于创建时、Inbox 仅首次事务生成；初始化 storage_usage 与 user_settings；生产 bootstrap 不接受明文 CLI 参数，使用隐藏 stdin；迁移前备份、审查 SQL；所有跨表写入 owner 校验。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/schema.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T02 数据库迁移、约束与单账号初始化"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T03: 服务端身份与限流

**Files:** `src/server/auth/{password,sessions,rate-limit,service}.ts`；`scripts/admin-reset.ts`；`src/app/api/v1/auth/{login,logout,me,sessions}/route.ts`；`src/app/api/v1/auth/sessions/[id]/route.ts`；`src/app/api/v1/auth/sessions/revoke-others/route.ts`

**Test:** `tests/integration/auth.test.ts`

**Interfaces:** Consumes: db/Actor；Produces: `login(username,password,device,ip)→SessionGrant`；`requireActor(request)→Actor`；`revoke(actor,id)→void`；`resetPassword(ownerId,password)→void`

**Acceptance mapping:** AC-01,AC-02

- [ ] **Step 1 — 编写失败测试 `tests/integration/auth.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  A/B 独立登录 token 不同且 DB 只存 hash；撤销 B `expect((await s.getMe(B)).status).toBe(401)`、A=200；第6次连续失败=429；统一密码错误、绝对/空闲过期、15分钟节流；重置密码所有旧 session=401。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/auth.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 使用成熟 Argon2id，依据 OWASP 及实际宿主基准选参数并记录；256-bit随机 session token hash SHA-256，cookie __Host-；登录生成 CSRF token 与 session 绑定（HMAC 使用 SESSION_SECRET，或独立随机存 hash；确定一种写 ADR）；独立持久化 IP/账号限流，代理可信来源按宿主实测；不锁死账号；密码重置撤销全部会话。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/auth.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T03 服务端身份与限流"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T04: API 鉴权包装、输入校验与幂等基础

**Files:** `src/server/{http,idempotency}.ts`；`src/lib/api-client.ts`；`src/server/auth/csrf.ts`；`src/app/(workspace)/layout.tsx`；`src/app/login/page.tsx`；`src/features/auth/LoginForm.tsx`

**Test:** `tests/integration/http.test.ts`

**Interfaces:** Consumes: requireActor；Produces: `withApi(schema,handler,options?)`；`mutateOnce(actor,operation,mutationId,payload,tx,fn)→T`；`apiFetch<T>(path,options)→T`

**Acceptance mapping:** AC-01,AC-18,AC-22

- [ ] **Step 1 — 编写失败测试 `tests/integration/http.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  非登录私人请求=401、无/跨 Origin 写=403、无 CSRF=403、错误输入=400；`expect(res.headers.get('cache-control')).toContain('no-store')`；同 mutation+payload 两次仅1次副作用，同 ID 不同 payload=409；安全回跳拒绝 //evil.test；未认证深链接跳 /login。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/http.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 标准化 Zod strict 与错误 envelope；mutation canonical hash、结果同事务写入，不保存临时 token；并发同 ID 通过唯一约束重读；建议保留90天，关键上传/恢复 idempotency 用任务长期记录，旧 mutation 客户端不得自动重放；安全 headers、no-store、Origin/CSRF、禁止堆栈；登录页接真实接口。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/http.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T04 API 鉴权包装、输入校验与幂等基础"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T05: 固定深色设计系统和全宽顶栏

**Files:** `src/app/globals.css`；`src/app/layout.tsx`；`src/components/layout/{TopNav,WorkspaceContainer,MobileNav}.tsx`；`src/components/ui/{EmptyState,ErrorState,ConfirmDialog,Toast}.tsx`；`src/app/(workspace)/layout.tsx`

**Test:** `tests/e2e/ui/theme.spec.ts`

**Interfaces:** Produces: `TopNav({active,account})`；`WorkspaceContainer({children})`；CSS tokens spec5.2

**Acceptance mapping:** AC-22,AC-25,AC-26,AC-27,AC-29

- [ ] **Step 1 — 编写失败测试 `tests/e2e/ui/theme.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  系统 light + reload 时 `expect(await page.locator('html').evaluate(e=>getComputedStyle(e).colorScheme)).toBe('dark')`；1440/1920/2560视口主体左右150/192/200px (±1px)，顶栏 x=0,width=viewport,height=56；375/768/1024无页面横向溢出；无 theme switch、无全局 sidebar；焦点和 reduced motion。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/ui/theme.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 复用 UI 子计划 Task1/2 视觉约束，不重建工程；顶栏 normal 24px padding、sticky；页面分区只用居中容器；语义链接/Tab，高亮、手机更多导航；原图/PDF不反色；颜色 token 不满足 AA 时只调整辅助文字/边框并记录。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/ui/theme.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T05 固定深色设计系统和全宽顶栏"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T06: 账号菜单、会话管理与容量显示

**Files:** `src/components/layout/AccountMenu.tsx`；`src/components/ui/QuotaMeter.tsx`；`src/features/settings/{AccountSettings,UsagePanel}.tsx`；`src/app/(workspace)/settings/page.tsx`；`src/server/services/usage.ts`；`src/app/api/v1/usage/route.ts`

**Test:** `tests/e2e/ui/account-menu.spec.ts`

**Interfaces:** Consumes: auth/me, auth/sessions, UsageSummary；Produces: `getUsage(actor)→UsageSummary`；`AccountMenu({account})`

**Acceptance mapping:** AC-02,AC-21,AC-30

- [ ] **Step 1 — 编写失败测试 `tests/e2e/ui/account-menu.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  鼠标进入119ms不展开、120ms展开；移向菜单后仍 visible；离开200ms隐藏；Enter/Space、Esc、外部点击、触屏；API 503 显示“用量暂不可用”而非0；`expect(page.getByTestId('quota-meter')).toHaveCount(1)`（打开菜单时，普通页面）；关闭后=0；设备撤销实测。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/ui/account-menu.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 用量从 storage_usage 和受限聚合读；数据库未测显示 null；缓存60s，后续上传/GC使失效；全局菜单300px右对齐；设置页详细用量/会话；登出与草稿保护在T16接入；禁止虚构会员/通知。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/ui/account-menu.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T06 账号菜单、会话管理与容量显示"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T07: 资源目录事务、稳定游标和树 API

**Files:** `src/server/services/resources.ts`；`src/server/repositories/resources.ts`；`src/lib/resource-name.ts`；`src/app/api/v1/resources/route.ts`；`src/app/api/v1/resources/tree/route.ts`；`src/app/api/v1/resources/[id]/route.ts`

**Test:** `tests/integration/resources.test.ts`

**Interfaces:** Produces: `listResources(actor,query)→Page<ResourceSummary>`；`tree(actor,parentId?)→FolderNode[]`；`createResource(actor,input)→ResourceSummary`；`updateResource(actor,id,input)→ResourceSummary`；`getResource(actor,id)→ResourceSummary`

**Acceptance mapping:** AC-01,AC-03,AC-04,AC-09

- [ ] **Step 1 — 编写失败测试 `tests/integration/resources.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  创建同名 Unicode NFC/大小写并行仅一成功；`.`、`../x`、超255字节拒绝；移动至后代/非目录/已删除父拒绝；深度32允许、33拒绝（含移动整子树）；陈旧 revision 409；排序同值用ID打破平局，50+下一页不重叠；跨 owner 猜 ID 404。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/resources.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 通过 recursive CTE 或有限祖先/后代查询同事务校验循环和深度；根不可变；活跃祖先检查；字段 NFC+统一 locale-independent casefold（明确选库并测试 CJK、组合字符）；分页 cursor 验证过滤绑定；文档创建正文同事务，sizeBytes UTF8；索引和 FK 双层保障。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/resources.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T07 资源目录事务、稳定游标和树 API"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T08: 工作台、目录树与基础文件页面

**Files:** `src/features/home/HomePage.tsx`；`src/features/files/{FileList,FileGrid,FileToolbar,FilePage}.tsx`；`src/components/layout/{DirectoryTree,DirectoryDrawer}.tsx`；`src/app/(workspace)/page.tsx`；`src/app/(workspace)/files/[id]/page.tsx`；`src/app/(workspace)/files/page.tsx`；`src/server/services/home.ts`；`src/app/api/v1/home/route.ts`

**Test:** `tests/e2e/ui/files.spec.ts`

**Interfaces:** Consumes: listResources/tree/create/update/get；Produces: `FilePage({folderId})`；`DirectoryTree({rootId,activeId,onNavigate})`；`getHome(actor)→HomeDto`

**Acceptance mapping:** AC-22,AC-25,AC-26,AC-28,AC-31

- [ ] **Step 1 — 编写失败测试 `tests/e2e/ui/files.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  240px树、容器不足800px抽屉；树无全局菜单/容量；选中行不导航、点击名称导航、Enter打开、F2重命名、Shift范围选中；返回还原筛选/滚动；`expect(home.recentEdited.length).toBeLessThanOrEqual(8)`、recent≤12；空目录可创建。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/ui/files.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 列表默认文件夹优先、44–48px行高、图标及细分隔；网格、面包屑、目录懒加载；URL存 sort/filter/cursor，session UI 状态保存 scroll/selection；未接功能明确 disabled 不假成功；固定/收藏等 T19 接入；所有真实 API 通过 TanStack Query。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/ui/files.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T08 工作台、目录树与基础文件页面"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T09: Kodo adapter 和原子额度预留

**Files:** `src/server/storage/{types,kodo,fake}.ts`；`src/server/services/quota.ts`；`src/server/repositories/usage.ts`；`src/server/services/settings.ts`；`src/app/api/v1/settings/route.ts`

**Test:** `tests/integration/quota.test.ts`

**Interfaces:** Produces: `ObjectStore {grantUpload(key,maxBytes,expiresAt),stat(key),signRead(key,options),delete(key),list(cursor)}`；`reserve(tx,ownerId,bytes)→void`；`getSettings/patchSettings`；`commitReservation/releaseReservation`

**Acceptance mapping:** AC-05,AC-21,AC-23

- [ ] **Step 1 — 编写失败测试 `tests/integration/quota.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  预算100、已用90，两并发各8预留：`expect(successCount).toBe(1); expect(physical+reserved).toBe(98)`；负/NaN/超安全整数拒绝；释放重复不产生负数；降预算不删已有数据；70/80/90阈值正确；超限409，清理允许。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/quota.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 统一真实 SDK 适配器与仅 test fake；预留 UPDATE ... WHERE physical+reserved+request<=budget 事务；统一默认9GB、100MB、200MB/天；漂移/对账失效时阻止新增，读取/清理仍可用；真实 token 严格 bucket:key/insertOnly/fsizeLimit/deadline；禁止以自报 hash 去重。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/quota.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T09 Kodo adapter 和原子额度预留"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T10: 直传 init/complete/cancel 状态机

**Files:** `src/server/services/uploads.ts`；`src/server/repositories/uploads.ts`；`src/app/api/v1/uploads/init/route.ts`；`src/app/api/v1/uploads/[id]/route.ts`；`src/app/api/v1/uploads/[id]/{complete,cancel,retry}/route.ts`

**Test:** `tests/integration/uploads.test.ts`

**Interfaces:** Consumes: ObjectStore,reserve,mutateOnce,getResource；Produces: `initUpload(actor,input)→UploadGrant`；`completeUpload(actor,taskId,input)→UploadResult`；`cancelUpload/retryUpload/getUpload`

**Acceptance mapping:** AC-05,AC-06,AC-07,AC-08,AC-09

- [ ] **Step 1 — 编写失败测试 `tests/integration/uploads.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  伪 complete 无 stat 对象拒绝；大小超预留/错误 key 拒绝；DB 提交失败后重试仅一个 resource、物理占用仅一次；取消后迟到上传不能 complete，预留直到过期+确认删除；同 init mutation 不生成不同 key；retry 不覆盖对象；重名 keepBoth/skip/replace 各行为测试。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/uploads.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** init 同事务授权目录、预留、唯一对象 key、任务；先持久化再发 token，重试只同 key，期限单调增加且取消后禁续；complete 先 stat 再事务 CAS 状态，校验目标、对象大小/etag/MIME/owner、替换目标 revision；预留→实际占用；失败/取消保留预留；skip 进入清理，不可假成功。恢复/派生专用模式 T19/T25 扩展，禁止普通路由绕过。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/uploads.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T10 直传 init/complete/cancel 状态机"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T11: 上传队列与文件批量交互

**Files:** `src/features/files/{UploadQueue,upload-client,folder-import,SelectionBar,ContextMenu}.tsx`；`src/features/files/upload-api.ts`；`src/app/(workspace)/layout.tsx`；`src/features/files/FilePage.tsx`

**Test:** `tests/e2e/uploads.spec.ts`

**Interfaces:** Consumes: uploads API；Produces: `enqueue(files,parentId)`；`cancel(taskId)`；`retry(taskId)`；`importFolder(entries,parentId)`

**Acceptance mapping:** AC-06,AC-07,AC-08,AC-09,AC-28

- [ ] **Step 1 — 编写失败测试 `tests/e2e/uploads.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  200项/并发3限制；模拟第2个失败第1个保留，进度仅 complete 200 后显示成功；路由变化队列不丢；相对路径 traversal 拒绝；重名询问三选项；失败可重试，不重新占用同 task；拖拽非法目标拒绝。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/uploads.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 浏览器 SDK 直传，AbortController取消，客户端超限预检服务端仍权威；folder import 分段校验创建目录；同批逐项报告；UI 采用 T08 列表行为，上传后 invalidate resources/usage/home，文件夹树更新。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/uploads.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T11 上传队列与文件批量交互"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T12: 软删除、恢复、复制和物理 GC

**Files:** `src/server/services/{trash,copy,batch}.ts`；`src/server/maintenance/gc.ts`；`src/app/api/v1/resources/[id]/{trash,restore,purge,copy}/route.ts`；`src/app/api/v1/resources/batch/route.ts`；`src/features/files/TrashPage.tsx`；`src/app/(workspace)/trash/page.tsx`

**Test:** `tests/integration/trash.test.ts`

**Interfaces:** Consumes: resources,quota,ObjectStore；Produces: `trash/restore/purge/copy(actor,id,input)`；`batch(actor,input)→BatchResult`；`gcOne(jobId)→JobResult`

**Acceptance mapping:** AC-09,AC-10,AC-11,AC-12

- [ ] **Step 1 — 编写失败测试 `tests/integration/trash.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  独立已删子项不随父恢复；重名恢复不覆盖；copy共享 blob，替换一个副本另一不变；当前/历史/备份引用阻止 purge 或 GC；24h前不删除；Kodo删除失败物理占用不减，404视成功仅减一次；deleting 后拒新引用；批量一项失败其他可成功。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/trash.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** delete_batch 事务标记活跃子树；purge 保留最小资源 tombstone (purged_at，blob_id null)，移除正文/关系前检查引用；版本附件、派生、任务、backup pins 全检查；GC 先事务切 deleting，网络删除，成功确认扣一次；外部调用不持事务；重试/租约 T26；默认回收站不自动清空。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/trash.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T12 软删除、恢复、复制和物理 GC"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T13: 短签、下载额度与安全预览

**Files:** `src/server/services/access.ts`；`src/app/api/v1/resources/[id]/access/route.ts`；`src/features/files/{PreviewDialog,InspectorDrawer,download-client}.tsx`；`src/features/assets/{PdfPreview,MediaPreview,ImagePreview,TextPreview}.tsx`

**Test:** `tests/integration/access.test.ts`

**Interfaces:** Consumes: ObjectStore,quota,resources；Produces: `issueAccess(actor,id,input)→AccessGrant`；`PreviewDialog({resource,onClose})`

**Acceptance mapping:** AC-01,AC-18,AC-19,AC-21,AC-28

- [ ] **Step 1 — 编写失败测试 `tests/integration/access.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  匿名/已删/不相关 versionId 404；5分钟普通、媒体15分钟；读估算超200MB 自动预览拒绝、人工需明确确认；外链不自动加载、SVG/HTML 仅下载；PDF签名过期续签保持页码；媒体恢复位置；关闭预览恢复选择和滚动；下载名防路径/header 注入。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/access.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 签发前校验资源 active、blob ready、历史引用/备份任务；原图按需加载、白名单 MIME+文件特征（有限头部/浏览器安全解码，不能验证则下载）；隔离资源域、nosniff/attachment、Range/CORS 按 T00；PDF.js 安全配置、禁脚本/附件自动打开；Office/PSD/ZIP 仅下载；多文件逐个/有界分卷；记估算非真实账单。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/access.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T13 短签、下载额度与安全预览"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T14: 文件系统 P0 验收与 UI 集成

**Files:** `src/features/files/{FilePage,FileToolbar,SelectionBar,ContextMenu}.tsx`；`src/features/settings/UsagePanel.tsx`；`src/features/files/TrashPage.tsx`

**Test:** `tests/e2e/file-workflow.spec.ts`

**Interfaces:** Consumes: T07–T13；Produces: end-to-end 文件操作闭环

**Acceptance mapping:** AC-09,AC-10,AC-21,AC-25,AC-28,AC-30,AC-31

- [ ] **Step 1 — 编写失败测试 `tests/e2e/file-workflow.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  登录→创建目录→上传→改名→复制→移动→下载→软删除→恢复→确认永久删除；共享原件不重复物理计量；用量只在菜单/设置；批量失败显示逐项报告；模拟 503 显示重试；图标/菜单键盘可操作。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/file-workflow.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 接通新建/上传/拖拽/批量操作与真实接口；确认弹窗清晰列出项目；资源更改失效 query；复核最终图：全宽顶栏、内置树、无固定三栏/常驻容量；记录阶段验收。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/file-workflow.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T14 文件系统 P0 验收与 UI 集成"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T15: 文档正文 CAS、链接索引和幂等保存

**Files:** `src/server/services/documents.ts`；`src/server/repositories/documents.ts`；`src/lib/markdown-links.ts`；`src/app/api/v1/documents/[id]/route.ts`

**Test:** `tests/integration/documents.test.ts`

**Interfaces:** Consumes: resources,mutateOnce；Produces: `getDocument(actor,id)→DocumentDto`；`saveDocument(actor,id,{markdown,baseRevision,mutationId})→DocumentDto`；`parseInternalLinks(markdown)→LinkRef[]`

**Acceptance mapping:** AC-11,AC-13,AC-14

- [ ] **Step 1 — 编写失败测试 `tests/integration/documents.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  A/B都从revision1保存，A成功2，B409 details.current.revision=2，A正文未改；响应丢失重试 mutation 仍2；相同正文不递增；超过1MiB=413；链接更新与保存回滚同事务；资源改名 revision 不影响正文 CAS。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/documents.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 用条件 UPDATE WHERE revision=baseRevision，事务中更新字节、时间、索引、首个旧正文快照及引用（T18补完整策略）；未知目标保留原文显示失效，不伪造 FK；parse AST 只解析实际链接/图片，不匹配代码块；保留当前/历史附件引用安全。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/documents.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T15 文档正文 CAS、链接索引和幂等保存"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T16: 本地草稿、自动保存与冲突对话

**Files:** `src/features/editor/{draft-store,save-controller}.ts；src/features/editor/{ConflictDialog,SaveIndicator}.tsx`；`src/features/editor/useDocumentSession.ts`；`src/components/layout/AccountMenu.tsx`

**Test:** `tests/unit/save-controller.test.ts`

**Interfaces:** Consumes: DocumentDto,SaveState,saveDocument；Produces: `DraftStore {get,put,remove,clearSynced}`；`createSaveController({docId,actor,initial,api,drafts,clock})` with `change/flush/reconnect/resolveConflict/dispose`

**Acceptance mapping:** AC-14,AC-15,AC-28

- [ ] **Step 1 — 编写失败测试 `tests/unit/save-controller.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  fake timer 1499ms无请求，1500ms一次；持续10秒必须提交；同一文档最大1 in-flight；旧响应不标新草稿 clean；断网刷新 IndexedDB草稿仍在；409保留base/local/cloud；选择云端可先导出，另存新文档、手动合并以最新revision；401保留草稿并暂停；退出提示未同步。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/unit/save-controller.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 本地短防抖、离开时 flush IndexedDB；保存队列合并最新，持久化未确认 mutation+payload，不用新ID重试旧请求；按账号/文档/客户端草稿ID隔离，跨标签不互相覆盖；检查重连云端 revision，三方 diff；关闭页面不保证网络完成，beforeunload 仅有 dirty；登出前确认、清理已同步本地缓存。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/unit/save-controller.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T16 本地草稿、自动保存与冲突对话"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T17: Markdown 阅读、编辑器三模式与附件

**Files:** `src/features/editor/{DocumentArticle,EditorWorkspace,EditorToolbar,Outline,MarkdownPreview,SourceEditor,RichEditor,attachments}.tsx`；`src/lib/markdown-policy.ts`；`src/app/(workspace)/editor/[id]/page.tsx`；`src/app/(workspace)/docs/page.tsx`

**Test:** `tests/e2e/editor.spec.ts`

**Interfaces:** Consumes: save controller,access/uploads；Produces: `DocumentArticle({doc})`；`EditorWorkspace({doc})`；`renderSafeMarkdown(markdown,resolveResource)`

**Acceptance mapping:** AC-13,AC-15,AC-18,AC-26,AC-28,AC-31

- [ ] **Step 1 — 编写失败测试 `tests/e2e/editor.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  中文/表格/任务/代码/链接 GFM往返保真；不支持语法禁止静默转换；`<script>`/onerror/javascript: 不执行；外链图片默认不发请求；粘贴图片失败不写失效链接，成功写 nexora://resource/UUID 而非签名URL；源码/富文本/分栏和Ctrl+S；<900px可用宽单面；默认阅读，专注模式隐藏树。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/editor.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** CodeMirror6为权威源码编辑；Milkdown 验证后启用；round-trip compare AST + 对未知节点/原始格式保留，失败明确仅源码。Markdown parser统一，raw HTML禁用、协议白名单、内链 resolver；附件通过 T10真实上传并保存稳定ID；导入UTF8严校验，导出.md；大纲/代码高亮/字数/状态；阅读760px、目录树局部。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/editor.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T17 Markdown 阅读、编辑器三模式与附件"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T18: 历史快照、历史附件与恢复

**Files:** `src/server/services/versions.ts`；`src/server/repositories/versions.ts`；`src/app/api/v1/documents/[id]/versions/route.ts`；`src/app/api/v1/documents/[id]/versions/[vid]/route.ts`；`src/app/api/v1/documents/[id]/versions/[vid]/restore/route.ts`；`src/features/editor/VersionHistory.tsx`；`src/server/services/documents.ts`

**Test:** `tests/integration/versions.test.ts`

**Interfaces:** Consumes: saveDocument,parseInternalLinks,ObjectStore；Produces: `listVersions/getVersion/createVersion/deleteVersion/restoreVersion(actor,docId,... )`；`snapshot(tx,doc,reason,pinned)`；`pruneVersions(ownerId)`

**Acceptance mapping:** AC-11,AC-13,AC-16

- [ ] **Step 1 — 编写失败测试 `tests/integration/versions.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  首改保留旧正文；变化且5分钟快照、无变化不写；31个自动/91天裁剪且 pinned受独立预算；恢复历史 new revision、恢复前快照；旧图替换后历史仍读取旧blob；删除被历史引用文件受阻，清历史后可进入GC；重复恢复不重复递增。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/versions.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 以 (document_id,revision) 唯一，首次保存前快照；自动按最近30且90天、手动 pinned明确预算；快照记录 version_assets 的实际 blob，普通访问不得随意指定 blob；恢复原文同时修复引用映射（历史资源已替换时创建/选择独立恢复资源引用旧blob，不篡改现有文件）；清理与GC引用检查同事务。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/versions.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T18 历史快照、历史附件与恢复"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T19: 素材库、缩略图与收藏标签

**Files:** `src/features/assets/{AssetPage,AssetGrid,MasonryGrid,thumbnail,ImageViewer}.tsx`；`src/server/services/{assets,tags,collections}.ts`；`src/app/(workspace)/assets/page.tsx`；`src/app/(workspace)/favorites/page.tsx`；`src/app/(workspace)/recent/page.tsx`；`src/app/api/v1/tags/route.ts`；`src/app/api/v1/tags/[id]/route.ts`；`src/app/api/v1/resources/[id]/tags/route.ts`；`src/app/api/v1/{favorites,recent,pinned}/route.ts`；`src/app/api/v1/{favorites,pinned}/[id]/route.ts`

**Test:** `tests/e2e/assets.spec.ts`

**Interfaces:** Consumes: resources/access/uploads；Produces: `generateThumbnail(file)→Blob|null`；`setTags(actor,id,tagIds,revision,mutationId)`；`toggleFavorite/pin/touchRecent`；asset scope

**Acceptance mapping:** AC-05,AC-09,AC-11,AC-19,AC-21

- [ ] **Step 1 — 编写失败测试 `tests/e2e/assets.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  最长边480、WebP quality .75，超大图失败显示通用图标；60项/页，可见附近仅请求缩略图签名、不自动原图；派生重复只一关联、额度不足只原图；收藏跨文件/素材一致，已删不显示；标签批量操作，recent 5分钟合并；图片全屏退出恢复网格位置。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/assets.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 浏览器限制解码像素默认40MP（可配置），Worker/Canvas可用则采用，保留原图；派生独立 upload grant/reservation/关联；Masonry CSS/虚拟化避免顺序跳动；图片缩放拖动/前后切换/元数据；tags唯一、所有者检查；首页收藏固定目录与活动摘要接通。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/assets.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T19 素材库、缩略图与收藏标签"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T20: 全局搜索、中文索引与命令面板

**Files:** `src/server/services/search.ts`；`src/server/repositories/search.ts`；`src/app/api/v1/search/route.ts`；`src/features/search/{SearchPage,CommandPalette}.tsx`；`src/app/(workspace)/search/page.tsx`；`src/components/layout/TopNav.tsx`；`drizzle/0001_search.sql（仅FTS验证通过）`

**Test:** `tests/integration/search.test.ts`

**Interfaces:** Consumes: resources/documents/tags；Produces: `search(actor,query)→Page<SearchHit>`；`rebuildSearchIndex(actor)→void`

**Acceptance mapping:** AC-17,AC-22,AC-28

- [ ] **Step 1 — 编写失败测试 `tests/integration/search.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  “绘画”、单字“画”、英文、%/_字面查询；标签+类型+父目录+日期+收藏组合；已删除排除；恶意 SQL不执行，摘要作为文本；limit 50、q 128字符，300ms防抖；陈旧响应不覆盖最新；10000资源/1000文档记录 P95。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/search.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** T00证据决定 FTS5 trigram（同步更新/重建）或 escaped LIKE + 参数化 + owner/active/范围先过滤；短词 fallback；索引可重建；不做PDF正文/OCR；Ctrl/Cmd+K只合适场景拦截，搜索结果深链，回退保留查询。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/search.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T20 全局搜索、中文索引与命令面板"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T21: 多设备同步、离线状态与资产 P1 验收

**Files:** `src/features/workspace/{query-client,sync-controller}.ts`；`src/features/editor/useDocumentSession.ts`；`src/features/home/HomePage.tsx`；`src/features/assets/AssetPage.tsx`

**Test:** `tests/e2e/multi-device.spec.ts`

**Interfaces:** Consumes: T03–T20；Produces: `attachWorkspaceSync(queryClient,sessionController)→cleanup`

**Acceptance mapping:** AC-02,AC-14,AC-15,AC-17,AC-28

- [ ] **Step 1 — 编写失败测试 `tests/e2e/multi-device.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  两个独立 browser context 登录；A改名上传后B窗口focus重新取数；B dirty不被refetch覆盖；关闭页停止轮询，活动页60s轻量检查；离线提示而非空列表；撤销B下一请求401并保留草稿；P0/P1素材标签收藏可用。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/multi-device.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** TanStack Query focus/reconnect、有限60s检查只活动页；保存/上传/删除/清理后失效相关 query keys；主动同步版本冲突交给T16；禁止实时 CRDT/高频轮询；设置显示本地缓存清除入口。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/multi-device.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T21 多设备同步、离线状态与资产 P1 验收"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T22: 知识库、双链、反向引用和模板

**Files:** `src/server/services/knowledge.ts`；`src/app/api/v1/documents/[id]/backlinks/route.ts`；`src/features/knowledge/{KnowledgePage,Backlinks,LinkPicker,TemplatePicker}.tsx`；`src/app/(workspace)/knowledge/page.tsx`；`src/features/editor/EditorWorkspace.tsx`

**Test:** `tests/e2e/knowledge.spec.ts`

**Interfaces:** Consumes: parseInternalLinks/saveDocument/search/resources；Produces: `backlinks(actor,id,cursor?)→Page<ResourceSummary>`；`applyTemplate(actor,templateId,parentId,name,mutationId)`（复用copy）

**Acceptance mapping:** AC-09,AC-11,AC-17,AC-31

- [ ] **Step 1 — 编写失败测试 `tests/e2e/knowledge.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  [[标题]]选择稳定ID；改名/移动仍可打开，标题可实时更新；删目标显示失效，恢复可用；反向引用只活跃文档；代码中的[[...]]不索引；模板创建独立正文，改模板不改变已创建内容；知识库树位于居中内容区。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/knowledge.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 模板文件夹按用户操作创建、普通Markdown资源；链接选择器写标准 Markdown nexora URI；同事务关系更新，反向引用页复用资源 DTO；缺失资源在渲染显示安全文本；关联文档/标签/目录统一视图。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/knowledge.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T22 知识库、双链、反向引用和模板"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T23: 完整创作 P1：斜杠、数学、Mermaid、打印

**Files:** `src/features/editor/{SlashMenu,MathBlock,DiagramBlock,PrintDocument}.tsx`；`src/lib/markdown-policy.ts`；`src/app/globals.css`

**Test:** `tests/e2e/editor-p1.spec.ts`

**Interfaces:** Consumes: editor modes,templates,markdown policy；Produces: `SlashMenu({onInsert})`；safe `MathBlock/DiagramBlock`；`printDocument()`

**Acceptance mapping:** AC-13,AC-18,AC-22,AC-31

- [ ] **Step 1 — 编写失败测试 `tests/e2e/editor-p1.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  斜杠插入标题/任务/代码/表格/模板；KaTeX trust=false，不支持命令无脚本；Mermaid strict，禁 click 外链与任意 HTML，超长/过多节点降级源码；打印PDF不显示导航工具栏，导出可读；专注模式退出恢复目录树。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/editor-p1.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 懒加载 KaTeX/Mermaid，默认图表代码≤32KiB/≤200节点（验证性能），失败原文可见；打印使用浏览器打印/保存PDF并保留正文与附件，打印纸面可为白底但应用UI仍暗色；不引入云端渲染服务。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/editor-p1.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T23 完整创作 P1：斜杠、数学、Mermaid、打印"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T24: 便携导出、完整备份快照与校验

**Files:** `src/server/services/backup-export.ts`；`src/server/repositories/backup.ts`；`src/features/settings/{BackupPanel,export-client}.tsx`；`src/lib/backup-format.ts`；`src/app/api/v1/backup/manifest/route.ts`；`src/app/api/v1/backup/manifest/[jobId]/route.ts`；`src/app/api/v1/backup/[jobId]/blob/[blobId]/access/route.ts`；`src/app/api/v1/backup/[jobId]/finish/route.ts`

**Test:** `tests/integration/backup-export.test.ts`

**Interfaces:** Consumes: db,access,GC references；Produces: `createManifest(actor,input)→BackupJob`；`manifestPage(actor,jobId,cursor?)→ManifestPage`；`finishExport(actor,jobId,report)→State`；`exportPortable(selection)`

**Acceptance mapping:** AC-11,AC-20,AC-24

- [ ] **Step 1 — 编写失败测试 `tests/integration/backup-export.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  一致快照后原文/文件修改不改变导出；pin 阻GC；复制共享blob只导出一次；缺失文件/校验不符报告 incomplete；有效相对链接重写，缺失报告；无密码/token/session；大数据不整包进内存；过期释放 pin，签名仅 job 引用。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/backup-export.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** metadata一致性快照事务写 chunks+pins，上限64MiB、1MiB请求分片；快照超限可拆范围或暂停写入后经明确确认调整；流式 SHA256（客户端成熟库）、分卷/逐项 fallback；manifest/report schema 严格；完整导出含历史与回收站默认；便携导出按资源映射安全相对路径；显示费用确认、最后成功时间、失败重试。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/backup-export.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T24 便携导出、完整备份快照与校验"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T25: 备份导入、隔离恢复与灾难恢复

**Files:** `src/server/services/backup-restore.ts`；`src/server/repositories/restore.ts`；`src/features/settings/restore-client.ts`；`src/app/api/v1/backup/restore/route.ts`；`src/app/api/v1/backup/restore/[jobId]/chunks/route.ts`；`src/app/api/v1/backup/restore/[jobId]/objects/[blobId]/{init,complete}/route.ts`；`src/app/api/v1/backup/restore/[jobId]/commit/route.ts`；`src/app/api/v1/backup/[jobId]/cancel/route.ts`

**Test:** `tests/integration/backup-restore.test.ts`

**Interfaces:** Consumes: manifest schema,quota,uploads,resources；Produces: `startRestore/acceptChunk/initRestoreObject/completeRestoreObject/commitRestore/cancelJob(actor,...)`

**Acceptance mapping:** AC-05,AC-11,AC-20,AC-24

- [ ] **Step 1 — 编写失败测试 `tests/integration/backup-restore.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  ../、绝对路径、重复条目、zip bomb、未知 schema、断裂关系、校验不符拒绝；已有 workspace 默认隔离，原资源不改变；空 workspace 恢复保留ID（映射初始根/Inbox）；同 job 重试不重复对象/元数据；预算不足预检失败；中断不发布半成品；恢复后版本、历史附件与标签可核验。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/backup-restore.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 导入只读取选定本地文件，限制 entry数量/解压比/解压总量及 manifest64MiB；先校验图、类型、大小和校验，再预留/直传，每个恢复对象记录 staging blob 与 old→new映射；客户端 SHA校验信任边界记录；最终事务发布可见资源，重写所有稳定 URI/版本引用；失败隔离、显式取消后GC；大规模超事务限制需分批隔离且最终原子可见或拒绝，不假称恢复。空库模式仅无用户内容时，按事务替换 bootstrap结构。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/backup-restore.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T25 备份导入、隔离恢复与灾难恢复"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T26: 维护作业、孤儿对账与日志

**Files:** `src/server/maintenance/{runner,reconcile,upload-cleanup,retention}.ts`；`src/server/services/activity.ts`；`src/app/api/v1/maintenance/run/route.ts`；`src/app/api/v1/activity/route.ts`；`src/features/settings/{UsagePanel,ActivityPanel}.tsx`

**Test:** `tests/integration/maintenance.test.ts`

**Interfaces:** Consumes: ObjectStore,quota,uploads,gc,versions,backup；Produces: `runMaintenance(actor,{limit})→JobSummary`；`reconcileUsage(actor)→UsageSummary`；`logActivity(tx,actor,event)`

**Acceptance mapping:** AC-07,AC-08,AC-12,AC-21

- [ ] **Step 1 — 编写失败测试 `tests/integration/maintenance.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  两个 worker 仅一 lease；过期租约可重试；迟到对象在 token 失效后清理成功才释放预留；Kodo 失败保留计量；外部未知对象只报告，不自动删除；物理/预留漂移阻新上传；日志无正文/签名/密码，30天裁剪；任务积压可见。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/maintenance.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** DB lease_token fencing，默认每批≤20项/≤10s（按宿主限制更小），指数退避（1min至24h）；每个外部副作用幂等，状态条件更新；对账完整分页且冻结新增预留/使用 reconciliation generation，完成再提交实际统计，部分失败不置零；只管理 app prefix；登录后有界触发或管理员按钮，托管调度有实测才启用；裁剪 recent/mutations/历史/过期备份/日志。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/maintenance.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T26 维护作业、孤儿对账与日志"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T27: 安全加固、负向测试与可访问性

**Files:** `src/server/http.ts`；`src/lib/markdown-policy.ts`；`next.config.ts`；`src/server/auth`；`src/components`；`tests/security/*`；`docs/engineering/security-review.md`

**Test:** `tests/e2e/security.spec.ts`

**Interfaces:** Consumes: 全部 API/页面；Produces: threat model, security evidence

**Acceptance mapping:** AC-01,AC-02,AC-18,AC-22,AC-27,AC-29,AC-30

- [ ] **Step 1 — 编写失败测试 `tests/e2e/security.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  无认证逐路由401；猜ID/篡改ownerId、任务ID/版本/backup blob拒绝；CSRF/SQL注入/XSS/路径穿越；检查 client bundle无秘密；CSP 阻止任意脚本、frame-ancestors none、no-referrer、no-store；session撤销；axe主要页面无 serious/critical；AA对比度文字4.5:1/大字及必要控件3:1；reduce motion。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/security.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 逐路由授权审计（含导出签名、历史、派生、维护），严格响应头和 CSP nonce/兼容策略，禁止任意服务端 URL 抓取；敏感字段日志脱敏；依赖审计并记录可接受风险；键盘焦点、触屏、空状态与危险确认；测试 CSP 实际生效，不靠截图。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/security.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T27 安全加固、负向测试与可访问性"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T28: 性能、跨浏览器与完整验收

**Files:** `scripts/seed-benchmark.ts`；`tests/e2e/release.spec.ts`；`docs/engineering/acceptance-results.md`

**Test:** `tests/e2e/release.spec.ts`

**Interfaces:** Consumes: all modules；Produces: AC-01–31 evidence and measured performance

**Acceptance mapping:** AC-01–31

- [ ] **Step 1 — 编写失败测试 `tests/e2e/release.spec.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  10000资源/1000文档，100KB编辑输入、1MiB源码；常规已认证网络 P75目录/工作台≤2s，搜索P95≤1.5s；记录 RTT/数据量/浏览器/region/耗时；Win/mac Chrome/Edge，Firefox/WebKit核心、375/768/1024/1440/1920/2560；实测恢复含历史与回收站；所有 AC-01–31 status 非 skipped。

- [ ] **Step 2 — 验证红灯。** `pnpm test:e2e -- tests/e2e/release.spec.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** 合成数据不上传9GB，负载模拟用虚拟对象；实际小样云 E2E 经费用授权；基准测≥30轮，冷/热区分；未达目标优化或申请修订，不伪造；所有P0/P1功能通过后方可发布；记录高危缺陷为阻断，手动视觉比对批准 PNG。
- [ ] **Step 4 — 验证绿灯。** `pnpm test:e2e -- tests/e2e/release.spec.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T28 性能、跨浏览器与完整验收"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Task T29: 部署、运行手册和最终发布闸门

**Files:** `Dockerfile`；`.dockerignore`；`.env.example`；`scripts/deploy-check.ts`；`docs/engineering/DEPLOYMENT.md`；`README.md`；`docs/engineering/release-checklist.md`

**Test:** `tests/integration/deploy-check.test.ts`

**Interfaces:** Consumes: Phase0 results,AC evidence；Produces: `pnpm deploy:check`、可重复构建/部署 runbook

**Acceptance mapping:** AC-20,AC-21,AC-23,AC-24

- [ ] **Step 1 — 编写失败测试 `tests/integration/deploy-check.test.ts`。** 将以下断言逐项实现为具名测试，fixture 只提供初始状态或故障注入，断言真实被测行为：

  prod 缺 HTTPS/私有 bucket/phase0 evidence/backup restore/费用确认时检查 nonzero；没有真实凭证不可声称上线；迁移空库/升级库 dry-run；构建产物不含 secret；测试回滚指向上个应用版本（兼容迁移）/前滚，真实 health 检查不泄密。

- [ ] **Step 2 — 验证红灯。** `pnpm test -- tests/integration/deploy-check.test.ts`；预期新增功能相关断言失败（不能以无关环境错误代替）。
- [ ] **Step 3 — 实现接口。** Vercel Hobby 仅条款合规个人非商业使用，否则 Node 容器替代（需用户选择托管与费用）；独立环境、正式 HTTPS 域名/CORS、IAM、账单告警；数据库迁移只由受控 CLI 执行，先备份、再部署，禁止每请求迁移；单账号初始化、密钥轮换、维护、备份与灾难恢复；Release checklist全通过且用户确认成本才生产部署。
- [ ] **Step 4 — 验证绿灯。** `pnpm test -- tests/integration/deploy-check.test.ts`；预期全部通过且无意外 skip；再运行 `pnpm typecheck && pnpm lint`。检查相关先前任务回归，必要时 `pnpm test`。
- [ ] **Step 5 — 独立提交。** 审查 `git diff`、只 stage 本任务文件；`git commit -m "feat: nexora T29 部署、运行手册和最终发布闸门"`。在执行日志记录 commit SHA、真实测试输出和任何阻断。

---

## Final handoff

- 全部 P0/P1、AC-01–31 与生产闸门通过，才能标记 Nexora V1.0 发布。
- 每阶段保存 `docs/engineering/execution-log.md`，包含任务状态、commit、测试命令与结果、风险、后续动作。阻断依赖时停在明确任务，不绕过隐私或改用收费服务。
- 执行前读取 `AGENTS.md` 和 `docs/engineering/OPERATIONS.md`，不要同时运行旧 UI 子计划。
- 如用户只允许文档交付，则不执行代码、迁移、购买或部署。
