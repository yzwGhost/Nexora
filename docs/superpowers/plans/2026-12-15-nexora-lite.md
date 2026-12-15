# Nexora Lite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the approved single-user local-run web workspace: file/folder management, Markdown editing, image/PDF preview, shared across two PCs via Turso + Qiniu Kodo.

**Architecture:** Next.js App Router modular monolith on localhost; every Kodo byte flows through local route handlers via the S3-compatible endpoint (no domain, no presigned URLs); Markdown bodies live in Turso with revision-CAS saves; tests run against in-memory libSQL + an in-memory ObjectStore, real-cloud acceptance stays gated behind probe scripts.

**Tech Stack:** Node ≥22, pnpm, Next.js 15 / React 19 / TypeScript 5, Drizzle ORM + @libsql/client, vitest + @testing-library/react + jsdom, CodeMirror 6, react-markdown + remark-gfm, sharp, @aws-sdk/client-s3 + @aws-sdk/lib-storage, argon2.

**Spec:** `docs/superpowers/specs/2026-12-15-nexora-lite-design.md` (approved 2026-12-15; UI mockup `docs/superpowers/specs/nexora-lite-files-ui.png`)

## Global Constraints

- Bind `127.0.0.1:3000` only; no public registration; every `/api/*` except `POST /api/auth/login` requires session cookie `nexora_session` (httpOnly, SameSite=Lax, 30 days).
- Credentials never reach the browser or git: `.env` gitignored; `.env.example` lists `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `KODO_ACCESS_KEY`, `KODO_SECRET_KEY`, `KODO_BUCKET`, `KODO_REGION`, `NEXORA_INITIAL_PASSWORD` (first run only).
- Kodo keys immutable: `files/<uuid>`, `thumbs/<uuid>.webp`; bucket private; S3 endpoint `s3.<KODO_REGION>.qiniucs.com`; no test-domain URLs anywhere.
- Limits: directory depth ≤32; single upload ≤200 MB (`NEXORA_MAX_UPLOAD_MB` overrides); `.md` import only if ≤2 MB and valid UTF-8; names ≤255 UTF-8 bytes, NFC, no empty/control chars/`/`/`\`/`.`/`..`; active same-parent name clash → 409.
- Markdown save = CAS on `revision`; 409 pauses autosave; explicit keep-mine / take-theirs / manual merge only. No push/polling sync anywhere.
- Streaming: uploads and downloads never buffer whole files in memory (image thumbnail source capped at 20 MB, else skip thumbnail).
- Palette tokens verbatim: background `#0A0A0A`, foreground `#EEEEEE`, primary `#FAB283`, accent `#9D7CD8`, muted `#808080`, success `#7FD88F`, warning `#F5A742`, error `#E06C75`, info `#56B6C2`; derived surfaces `#141414`/`#1C1C1C`, border `#2C2C2C`; dark only; top nav full-width, content gutters 150–200px on wide screens.
- API errors: JSON `{ "error": string, "code"?: string }`; 401 unauth, 404 missing/deleted, 400 validation, 409 conflict/clash.
- Cloud acceptance (spec §10) stays BLOCKED until Task 11 probes pass on real isolated resources with user authorization; local PASS never implies cloud PASS.
- `NEXORA_STORE=memory` (optional env) selects MemoryObjectStore for local dev/tests only; default requires Kodo env and uses S3. `TURSO_DATABASE_URL` accepts `file:` URLs for local dev; production uses remote Turso.

## Review Focus

1. Non-UTF-8 or >2 MB `.md` upload must fall back to binary file storage, never a corrupt/partial import (Task 5 test).
2. Range requests past EOF or malformed (`bytes=999-`, `bytes=abc`) must yield 416/400, not 500; PDF seeking relies on this (Task 6 test).
3. Moving a folder into its own descendant or beyond depth 32 must be rejected 400, tree must stay acyclic (Task 3 test).
4. Saving a doc that was soft-deleted meanwhile must 404, never resurrect it (Task 4 test).
5. Purge whose Kodo delete fails must still remove DB rows and record the key in `pending_cleanup`, not block or silently leak (Task 7 test).

## File Structure

```
package.json / tsconfig.json / next.config.ts / vitest.config.ts / drizzle.config.ts / .env.example / .gitignore
src/db/schema.ts            Drizzle tables: users, sessions, nodes, pending_cleanup
src/db/index.ts             createDb(url, token?) factory + app singleton + migrate()
src/db/migrations/          drizzle-kit generated SQL
src/lib/names.ts            normalizeName / nameKey / validateName
src/lib/auth.ts             argon2 hash/verify, session issue/verify/revoke, requireSession, bootstrap
src/lib/nodes.ts            create/list/tree/rename/move/softDelete/ensureAssetsFolder
src/lib/docs.ts             getDoc / saveDocCas
src/lib/storage.ts          ObjectStore interface, S3ObjectStore, MemoryObjectStore, createObjectStore
src/lib/thumbs.ts           makeThumbnail (sharp, WebP, longest edge 400px)
src/lib/trash.ts            listTrash / restore / purge
src/lib/usage.ts            getUsage
src/app/api/**/route.ts     one route file per endpoint group (see tasks)
src/app/(shell)/layout.tsx  top nav + centered container + globals.css tokens
src/app/login/page.tsx
src/app/files/page.tsx      + src/components/files/{Tree,FileTable,FileGrid,Toolbar,PreviewDialog}.tsx
src/app/doc/[id]/page.tsx   + src/components/editor/{Editor,ConflictBanner,editorState.ts}
src/app/trash/page.tsx  src/app/settings/page.tsx
scripts/probe/kodo-s3.ts  scripts/probe/turso-remote.ts
tests/lib/*.test.ts  tests/api/*.test.ts  tests/ui/*.test.tsx
```

---

### Task 1: Scaffold, schema, names, DB factory

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `drizzle.config.ts`, `.env.example`, `.gitignore`, `src/db/schema.ts`, `src/db/index.ts`, `src/lib/names.ts`, placeholder `src/app/layout.tsx` + `src/app/page.tsx`
- Test: `tests/lib/names.test.ts`, `tests/lib/schema.test.ts`

**Interfaces:**
- Produces: `createDb(url: string, authToken?: string): LibSQLDatabase`; `migrate(db): Promise<void>`; schema exports `users, sessions, nodes, pendingCleanup`; `normalizeName(raw: string): string`; `nameKey(name: string): string`; `validateName(name: string): void` (throws `NameError`); node columns per spec §06 plus `thumb_size INTEGER`, `pending_cleanup(key TEXT PK, created_at)`.

- [ ] **Step 1: Scaffold** — `pnpm init`; install deps listed in Tech Stack (pin majors, lockfile records exact); scripts: `dev`, `build`, `start` (`next start -H 127.0.0.1 -p 3000`), `test` (`vitest run`), `db:generate`, `db:migrate`; vitest environment node by default, jsdom per-file for `tests/ui`.
- [ ] **Step 2: Write failing names tests** — `tests/lib/names.test.ts`: `validateName("")` throws; `"a/b"`, `"a\\b"`, `"."`, `".."`, `"a\u0000b"` throw; 256-byte name throws, 255-byte passes; `nameKey("ＡＢＣ") === nameKey("abc")` (NFC + case fold); `normalizeName` returns NFC.
- [ ] **Step 3: Run** `pnpm test tests/lib/names.test.ts` — expect FAIL (module missing).
- [ ] **Step 4: Implement `src/lib/names.ts`** — NFC normalize; fold via `toLowerCase()` after NFC; byte length via `Buffer.byteLength`; reject list per Global Constraints.
- [ ] **Step 5: Write failing schema tests** — `tests/lib/schema.test.ts` with `createDb(":memory:")` + `migrate`: insert root + two children; active duplicate `(parent_id, name_key)` insert rejects; after soft-delete of one, same name insert succeeds; orphan `parent_id` insert rejects (FK on); `pending_cleanup` insert/select works.
- [ ] **Step 6: Run** — expect FAIL (schema missing).
- [ ] **Step 7: Implement schema + factory + migrate** — Drizzle sqlite tables per spec §06; partial unique index `WHERE deleted_at IS NULL`; `migrate()` uses drizzle libsql migrator, idempotent; generate migration via `pnpm db:generate`.
- [ ] **Step 8: Run** `pnpm test` — expect PASS; `pnpm build` — expect success.
- [ ] **Step 9: Commit** — `git add` the created paths; `git commit -m "feat: scaffold Nexora Lite with schema, migrations and name rules"`.

### Task 2: Auth, bootstrap, auth routes

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/login/route.ts`, `.../logout/route.ts`, `.../password/route.ts`
- Test: `tests/lib/auth.test.ts`, `tests/api/auth.test.ts`

**Interfaces:**
- Consumes: Task 1 `createDb`, schema.
- Produces: `hashPassword(pw): Promise<string>`; `verifyPassword(hash, pw): Promise<boolean>`; `issueSession(db, userId): Promise<{token, expiresAt}>`; `verifySession(db, token): Promise<SessionRow | null>`; `revokeAllSessions(db, userId)`; `requireSession(req: Request): Promise<SessionRow>` (throws `AuthError`); `ensureBootstrap(db): Promise<void>` (if users empty and `NEXORA_INITIAL_PASSWORD` set: argon2id hash, create user + root folder named `我的工作空间`); `jsonError(status, error, code?)` helper in `src/lib/http.ts`.

- [ ] **Step 1: Write failing auth tests** — hash/verify roundtrip + wrong password false; session verify returns row before expiry, null after (fake expiry); `revokeAllSessions` invalidates; bootstrap creates exactly one user + one root, second call no-op; bootstrap without env var throws.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement `src/lib/auth.ts` + `src/lib/http.ts`** — token = 32 random bytes hex, store sha256; cookie parse helper; in-memory login rate limit: 5 failures per IP per 15 min → 429.
- [ ] **Step 4: Write failing API tests** — call route handlers with `Request`: login wrong pw 401; correct pw sets cookie + 200; protected route without cookie 401; password change revokes old session (old cookie 401 afterwards); 6th failed login 429.
- [ ] **Step 5: Run** — expect FAIL.
- [ ] **Step 6: Implement the three routes** — login runs `ensureBootstrap` first; logout deletes session row + clears cookie; password verifies old, hashes new, `revokeAllSessions`, issues fresh session.
- [ ] **Step 7: Run** `pnpm test` — PASS.
- [ ] **Step 8: Commit** — `git commit -m "feat: single-account auth with sessions, bootstrap and rate limit"`.

### Task 3: Nodes library + nodes/tree routes

**Files:**
- Create: `src/lib/nodes.ts`, `src/app/api/nodes/route.ts`, `src/app/api/nodes/[id]/route.ts`, `src/app/api/tree/route.ts`
- Test: `tests/lib/nodes.test.ts`, `tests/api/nodes.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `createNode(db, {parentId, kind, name, mime?, size?, kodoKey?, thumbKey?, content?}): Promise<NodeRow>`; `listNodes(db, parentId, q?): Promise<NodeRow[]>` (folders first, then `name_key`; `q` = global active search, `name_key LIKE %nameKey(q)%`, limit 100); `getTree(db): Promise<TreeNode[]>` (folders only, active); `renameNode(db, id, name)`; `moveNode(db, id, newParentId)`; `softDelete(db, id)` (recursive subtree); `ensureAssetsFolder(db): Promise<string>` (root child `Assets`, created on first call); `getNode(db, id)` (active only, else null); error classes `NameClashError` (→409) and `MoveError` (→400).

- [ ] **Step 1: Write failing lib tests** — create folder/markdown/file rows; duplicate active name 409-path (`NameClashError`); rename into clash rejects; move into own descendant rejects (`MoveError`); move to depth 33 rejects; soft-delete folder marks whole subtree; `ensureAssetsFolder` idempotent; list folders-first; search finds Chinese substring.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement `src/lib/nodes.ts`** — move checks ancestry walk + depth in one transaction; soft-delete sets `deleted_at` on subtree in one UPDATE with recursive id collection.
- [ ] **Step 4: Write failing API tests** — GET list requires session; POST creates; PATCH rename/move maps `MoveError`→400, clash→409; DELETE soft-deletes; GET tree returns nested folders.
- [ ] **Step 5: Run** — expect FAIL.
- [ ] **Step 6: Implement routes** — thin handlers over lib, `jsonError` mapping.
- [ ] **Step 7: Run** `pnpm test` — PASS.
- [ ] **Step 8: Commit** — `git commit -m "feat: node tree CRUD with move guards and soft delete"`.

### Task 4: Markdown CAS + doc routes

**Files:**
- Create: `src/lib/docs.ts`, `src/app/api/doc/[id]/route.ts`
- Test: `tests/lib/docs.test.ts`, `tests/api/doc.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `getDoc(db, id): Promise<{content, revision, ...meta} | null>`; `saveDocCas(db, id, content, revision): Promise<{ok: true, revision: number} | {ok: false, server: {content, revision}}>`; PUT body `{content, revision}`.

- [ ] **Step 1: Write failing tests** — save increments revision; two sequential saves with stale revision: second returns `{ok:false}` with server content; concurrent saves via two `createDb` connections on same file URL (use temp file libSQL, not `:memory:`): exactly one ok; save on soft-deleted doc → null/404 path, row stays deleted (Review Focus 4); size recomputed as UTF-8 bytes.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement `src/lib/docs.ts`** — the spec §06 CAS UPDATE verbatim; `rowsAffected === 0` → re-read: deleted → 404 path, else conflict payload.
- [ ] **Step 4: Write failing API tests** — GET returns content+revision; PUT ok 200 `{revision}`; PUT stale 409 `{error, code:"REVISION_CONFLICT", server:{content,revision}}`; PUT deleted 404.
- [ ] **Step 5: Run** — expect FAIL.
- [ ] **Step 6: Implement route**.
- [ ] **Step 7: Run** `pnpm test` — PASS.
- [ ] **Step 8: Commit** — `git commit -m "feat: markdown CAS saves with explicit conflict payload"`.

### Task 5: ObjectStore, thumbnails, upload route

**Files:**
- Create: `src/lib/storage.ts`, `src/lib/thumbs.ts`, `src/app/api/upload/route.ts`
- Test: `tests/lib/storage.test.ts`, `tests/api/upload.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `interface ObjectStore { put(key: string, body: ReadableStream<Uint8Array>, size: number): Promise<void>; get(key: string, range?: {start: number, end: number}): Promise<{stream: ReadableStream<Uint8Array>, size: number}>; delete(key: string): Promise<void> }`; `MemoryObjectStore` (Map-backed, honors range); `S3ObjectStore` (client-s3 + lib-storage `Upload`, partSize 8 MB); `createObjectStore(): ObjectStore` (`NEXORA_STORE=memory` → memory; else Kodo env required, S3; missing env → throw); `makeThumbnail(buf: Buffer): Promise<Buffer>` (sharp → WebP, longest edge 400).

- [ ] **Step 1: Write failing tests** — MemoryObjectStore put/get roundtrip + range slice + delete; `makeThumbnail` on a 800×600 PNG buffer yields WebP with max edge 400; upload route (MemoryObjectStore injected): binary file creates node + `files/<uuid>` key; image also creates `thumbs/<uuid>.webp` + `thumb_size`; `.md` ≤2 MB valid UTF-8 creates `kind='markdown'` with content in DB and **no** Kodo object; invalid-UTF-8 `.md` and 3 MB `.md` fall back to binary file (Review Focus 1); 201 MB upload rejected 400 before streaming; same-name clash 409 leaves no orphan object.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement storage + thumbs** — S3 put via `Upload`; get via GetObject with `Range` header; stream passthrough, no full buffering; thumbnail source >20 MB → skip.
- [ ] **Step 4: Implement upload route** — `req.formData()`; size guard; `.md` branch: TextDecoder(`fatal:true`) ≤2 MB; on Kodo put failure after node insert → delete node (compensate); editor uploads pass `parentId` = Assets id via `ensureAssetsFolder`.
- [ ] **Step 5: Run** `pnpm test` — PASS.
- [ ] **Step 6: Commit** — `git commit -m "feat: streaming upload with md import, thumbnails and S3 store"`.

### Task 6: Content + thumb download routes

**Files:**
- Create: `src/app/api/nodes/[id]/content/route.ts`, `src/app/api/nodes/[id]/thumb/route.ts`
- Test: `tests/api/content.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5 (`ObjectStore`, `getNode`).
- Produces: GET content streams with `Content-Type` from node, `Content-Disposition` from `?disposition=` (default `attachment`), `Accept-Ranges: bytes`; valid Range → 206 + `Content-Range`; thumb route serves `thumb_key` inline, 404 when absent.

- [ ] **Step 1: Write failing tests** — full GET 200 streams stored bytes; `bytes=0-3` → 206 first 4 bytes + correct `Content-Range`; `bytes=999999-` on 10-byte object → 416; `bytes=abc` → 400 (Review Focus 2); markdown node content served from DB as `text/markdown`; deleted node 404; unauth 401; thumb 404 for non-image.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement routes** — parse Range strictly (`bytes=start-end|start-|-suffix`), clamp end to size-1, start ≥ size → 416; pipe store stream into `Response` body.
- [ ] **Step 4: Run** `pnpm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat: range-aware streaming downloads and thumbnails"`.

### Task 7: Trash + usage

**Files:**
- Create: `src/lib/trash.ts`, `src/lib/usage.ts`, `src/app/api/trash/route.ts`, `src/app/api/trash/[id]/restore/route.ts`, `src/app/api/trash/[id]/route.ts`, `src/app/api/usage/route.ts`
- Test: `tests/lib/trash.test.ts`, `tests/api/trash.test.ts`

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: `listTrash(db)` (delete roots only); `restore(db, id, newName?)` (original parent active → there, else root; clash → `NameClashError` unless `newName`); `purge(db, id, store)` (subtree rows deleted in one tx, then best-effort `store.delete` per key incl. thumbs; failures inserted into `pending_cleanup`); `getUsage(db)` → `{fileBytes, thumbBytes, docBytes, nodeCount}`.

- [ ] **Step 1: Write failing tests** — trash lists only roots; restore to live parent; restore with deleted parent lands at root; restore clash rejects, `newName` succeeds; purge cascades subtree and deletes objects; store.delete throwing still removes rows and records key in `pending_cleanup` (Review Focus 5); usage sums match inserted sizes.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement lib + routes** — restore/purge/usage handlers thin; DELETE trash = purge.
- [ ] **Step 4: Run** `pnpm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat: trash restore/purge with cleanup ledger and usage"`.

### Task 8: UI shell, login, files page

**Files:**
- Create: `src/app/globals.css`, `src/app/(shell)/layout.tsx`, `src/app/login/page.tsx`, `src/app/files/page.tsx`, `src/components/files/{Tree,FileTable,FileGrid,Toolbar,PreviewDialog}.tsx`, `src/lib/client.ts` (fetch wrapper handling 401→/login)
- Test: `tests/ui/files.test.tsx`

**Interfaces:**
- Consumes: Tasks 2–6 API shapes.
- Produces: shell with full-width top nav (文件/回收站/设置 + search + avatar), centered container `--gutter: clamp(150px, 10vw, 200px)` at ≥1440px, 48/24/16px below; tokens from Global Constraints as CSS vars; `PreviewDialog` (image original / PDF iframe via content route `disposition=inline`).

- [ ] **Step 1: Write failing UI tests** (jsdom + testing-library) — FileTable renders folders first, row click on folder navigates, on `.md` links `/doc/[id]`, on pdf/png opens dialog; name-clash dialog shows server error; grid view renders thumb URLs.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement shell + login + files page** — match mockup `nexora-lite-files-ui.png`: tree 240px collapsible (drawer <800px content width), breadcrumb, toolbar 新建/上传/搜索/排序/视图切换; row-level ops only (重命名/移动/下载/删除 via ··· menu), no multi-select/batch (spec non-goal); upload progress via XHR; list columns 名称/大小/修改时间.
- [ ] **Step 4: Run** `pnpm test` — PASS.
- [ ] **Step 5: Browser verification** — `pnpm dev` with `TURSO_DATABASE_URL=file:./local.db` + `NEXORA_STORE=memory` (dev convenience per Global Constraints); seed via bootstrap; in browser: login, create folder, upload png+pdf+md, grid/list toggle, preview image & PDF, rename clash error, move dialog, delete→trash. Checklist all green.
- [ ] **Step 6: Commit** — `git commit -m "feat: dark shell, login and files page per approved mockup"`.

### Task 9: Markdown editor page

**Files:**
- Create: `src/app/doc/[id]/page.tsx`, `src/components/editor/{Editor,ConflictBanner,editorState.ts}`, `src/components/editor/useAutosave.ts`
- Test: `tests/ui/editorState.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6 (`GET/PUT /api/doc/:id`, upload, content URL).
- Produces: `editorState` reducer: states `clean|dirty|saving|conflict`; events `edit`, `saved(revision)`, `conflict(server)`, `keepMine`, `takeTheirs`, `load(content,revision)`; autosave debounce 2000 ms + blur + Ctrl+S; **no autosave while `conflict`**; image insert = toolbar upload + paste handler → upload to Assets → insert `![name](/api/nodes/<id>/content)` at cursor.

- [ ] **Step 1: Write failing reducer tests** — edit→dirty; saved→clean with new revision; conflict→conflict and stores server payload; keepMine→dirty with revision = server.revision (explicit overwrite next save); takeTheirs→clean with server content; edit while conflict stays conflict (autosave paused).
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement reducer + autosave hook**.
- [ ] **Step 4: Implement page** — read mode default (react-markdown + remark-gfm, ≤760px); edit = CodeMirror 6 markdown + live preview split (single pane <900px); save status indicator uses success/warning tokens; ConflictBanner shows server content side-by-side with three actions per spec §06.
- [ ] **Step 5: Run** `pnpm test` — PASS.
- [ ] **Step 6: Browser verification** — edit+autosave; open same doc in second browser profile, save both → second gets conflict banner; keep-mine overwrites explicitly; take-theirs loads other; paste screenshot inserts image and preview renders it logged-in.
- [ ] **Step 7: Commit** — `git commit -m "feat: markdown editor with autosave, conflict banner and image insert"`.

### Task 10: Trash + settings pages

**Files:**
- Create: `src/app/trash/page.tsx`, `src/app/settings/page.tsx`
- Modify: `src/lib/trash.ts`, `src/app/api/trash/route.ts` (add `subtreeCount` to list response)
- Test: `tests/ui/trash.test.tsx`

**Interfaces:**
- Consumes: Tasks 2, 7.
- Produces: trash table (名称/原位置/删除时间 + 恢复/彻底删除); purge confirm dialog shows subtree file+folder counts; settings: usage bars (fileBytes/thumbBytes/docBytes), password form, logout.

- [ ] **Step 1: Write failing tests** — restore clash prompts rename input; purge dialog renders counts from API preview (`GET /api/trash` includes `subtreeCount`); settings renders usage numbers.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement pages** (add `subtreeCount` to `listTrash` response).
- [ ] **Step 4: Run** `pnpm test` — PASS.
- [ ] **Step 5: Browser verification** — delete folder with children, restore after parent purged lands at root, purge shows counts and empties trash, settings usage updates after upload, password change logs out other profile.
- [ ] **Step 6: Commit** — `git commit -m "feat: trash and settings pages"`.

### Task 11: Real-cloud probe gate (spec §10)

**Files:**
- Create: `scripts/probe/kodo-s3.ts`, `scripts/probe/turso-remote.ts`, `docs/engineering/phase0-lite-results.md`
- Test: probe scripts are the test; `pnpm probe:lite` runs both.

**Interfaces:**
- Consumes: Tasks 1, 5 (`S3ObjectStore`, `createDb`).
- Produces: JSON per-check `{name, status: PASS|FAIL|BLOCKED, evidence}`; BLOCKED when credentials/authorization env absent (`PROBE_ALLOW=1` + isolated `PROBE_TURSO_URL`/`PROBE_KODO_BUCKET` required); never touches production resources.

- [ ] **Step 1: Implement kodo-s3 probe** — ≤5 MB total throwaway objects: put/get/range/delete via S3 endpoint; unsigned GET expects 403; wrong-key get rejects; record status codes + latency; cleanup own objects; cleanup failure recorded, not hidden.
- [ ] **Step 2: Implement turso-remote probe** — two connections: concurrent CAS one winner; FK orphan rejected; rollback leaves 0 rows; partial unique index active-clash; Chinese LIKE hit; report row-read/write counters if exposed.
- [ ] **Step 3: Run without credentials** `pnpm probe:lite` — expect all BLOCKED, exit 0, output `No remote request performed`.
- [ ] **Step 4: Write results doc** — record BLOCKED state, exact commands, and the user-authorization checklist (isolated test db/bucket, cost confirmation) required before a real run; real run happens only with user go-ahead, results appended.
- [ ] **Step 5: Commit** — `git commit -m "feat: gated real-cloud probes for Kodo S3 and Turso"`.