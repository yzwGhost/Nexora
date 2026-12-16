# Nexora 交付与运维手册

本文覆盖 T10 的双机验收、数据导出/备份、凭证轮换与恢复步骤。真实凭证只保存在每台电脑被 Git 忽略的 `.env.local` 中。

## 1. 双机验收

### 1.1 前置条件

两台电脑都需要：

- clone 同一仓库并安装依赖：`pnpm install`
- 使用同一套 `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`，并执行 `pnpm db:migrate`
- 使用同一套 `QINIU_ACCESS_KEY` / `QINIU_SECRET_KEY` / `QINIU_BUCKET` / `QINIU_ZONE` / `QINIU_UPLOAD_HOST`
- 使用相同的 `NEXTAUTH_SECRET`（便于跨设备复用会话；至少两边都能登录同一管理员账号）
- 分别启动 `pnpm dev`，访问 `http://127.0.0.1:5173`

### 1.2 自动化双会话验收记录（2026-12-16）

本机无法替代第二台电脑的真实物理操作，但已使用 Playwright 启动两个相互独立的浏览器上下文（独立 Cookie / 独立 Session）指向同一远端 Turso 与 Kodo，自动化覆盖：

- 会话 A 上传 PDF、PNG 与 Markdown；会话 B 刷新文件库并读取/预览/下载三个文件
- 会话 B 编辑 Markdown 保存为新版本；会话 A 重新打开后看到新版本内容
- 会话 A 基于旧版本保存被 409 拒绝，展示远端版本号/时间；远端内容未被覆盖
- 测试见 `tests/e2e/delivery.spec.ts`

### 1.3 第二台电脑人工复核清单

在电脑 A、电脑 B 分别登录后按顺序执行：

1. 电脑 A 在文件库上传 PDF、图片和 Markdown 文件。
2. 电脑 B 刷新文件库，确认三个文件出现，点击预览并下载，核对内容正确。
3. 电脑 B 打开 Markdown 文档进入编辑器，修改后点击“保存”，确认提示新版本号。
4. 电脑 A 刷新/重新打开该文档，确认看到电脑 B 保存的新版本内容与版本历史。
5. 电脑 A、电脑 B 同时打开同一 Markdown：
   - 电脑 B 先保存产生新版本；
   - 电脑 A 基于旧版本再保存；
   - 电脑 A 应看到“版本冲突”，展示远端版本号和远端修改时间，且远端内容未被覆盖；
   - 分别验证“重新加载远端”和“保留本地副本”两个选择。
6. 额外可靠性检查：
   - 退出登录后访问受保护页面应跳转登录页；过期 Session 访问 API 返回 401；
   - 选择不支持的文件或扩展名不匹配的文件上传，应返回明确错误；
   - 临时填写错误的七牛或 Turso 配置（或断网）后，应看到“存储服务尚未配置/存储对象暂时无法确认/无法加载数据”等受控提示，不泄露密钥；
   - 在回收站恢复并永久删除测试文件，永久删除前必须二次确认。

## 2. 数据导出与备份

### 2.1 原文件与 Markdown 导出

- 文件库/预览页的“下载”按钮调用 `GET /api/documents/[documentId]/download`，校验 Session 与文档归属后由服务端读取短时签名 URL，并以附件返回原始文件。
- 编辑器工具栏提供“导出 Markdown”，导出当前 Markdown 对象（`.md` 文件）。
- 历史版本可在预览页的版本历史中点击“查看”，再下载对应版本；恢复历史版本会创建新的当前版本，不覆盖旧对象。

### 2.2 Turso 数据库备份与恢复

- **备份：** 使用 Turso 控制台/CLI 导出当前数据库（例如 `turso db dump <数据库名> > nexora-backup.sql`，实际命令以本机 Turso CLI 版本为准），或通过 libSQL 连接导出所有表的 JSON/SQL 快照。备份应包含：`users`、`sessions`、`folders`、`documents`、`document_versions`、`markdown_search`、`upload_intents`、`storage_cleanup_queue` 以及 FTS 表/触发器（由 migration `0003_markdown_fts.sql` 创建）。
- **恢复：** 新建空 Turso 数据库，更新 `.env.local` 的 `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`，执行 `pnpm db:migrate`，再导入备份 SQL/数据并核对各表行数。
- **一致性：** 数据库记录 `document_versions.storage_key`，Kodo Bucket 中保存实际对象；备份/迁移必须同时保留二者。`document_versions.storage_key` 与 Kodo 对象 key 一一对应。
- **清理队列：** `storage_cleanup_queue` 中的 key 是失败事务或永久删除后待清理的 Kodo 对象，可按 key 在 Kodo 控制台删除后再清理对应队列记录。

## 3. 凭证轮换与恢复

1. **NEXTAUTH_SECRET**
   - 生成新的随机高熵字符串，更新两台电脑的 `.env.local`，重启服务。
   - 旧 Session 因 HMAC 校验失败全部失效，两台电脑重新登录即可。
2. **管理员密码**
   - `INITIAL_ADMIN_PASSWORD` 只在数据库无用户时用于首次初始化，修改环境变量不会修改已有密码。
   - 轮换时在受信任环境用 bcrypt（cost 12）生成新哈希，更新 `users.password_hash` 与 `updated_at`，并同时轮换 `NEXTAUTH_SECRET` 让旧会话失效。
3. **Turso Token**
   - 在 Turso 控制台/CLI 为数据库创建新 Token，更新两台电脑的 `TURSO_AUTH_TOKEN` 并重启验证连接，再吊销旧 Token。
4. **七牛云 AccessKey / SecretKey**
   - 在七牛控制台密钥管理创建新密钥对，更新两台电脑的 `QINIU_ACCESS_KEY` / `QINIU_SECRET_KEY` 并重启，验证上传、预览、下载正常后再禁用/删除旧密钥。
5. **恢复顺序**
   - 先确认数据库可连接与 migration 完整，再确认 Kodo 凭证和 Bucket 对象可读取，最后启动应用并执行质量门禁。
   - 如果密钥疑似泄露：立即轮换对应密钥和 `NEXTAUTH_SECRET`，检查 Git 历史与日志不包含真实值，检查 `storage_cleanup_queue` 与异常对象。

## 4. 安全与质量门禁

发布前在后端仓库根目录执行：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

同时确认：

- `.env.local`、Token、密钥、Session/Cookie 未进入 Git。
- 上传、预览、下载、编辑、版本、回收站、搜索和元数据 API 均校验登录状态与资源归属。
- 1440px 与窄屏无水平溢出；键盘可聚焦且焦点环可见；状态同时通过文本/ARIA 表达。
- 图片与 PDF 预览不应用反色滤镜。
