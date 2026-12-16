# Nexora

Nexora 是一个仅 Web 端的个人数字工作空间，用于管理 Markdown、PDF 和图片。

当前仓库已完成 **T08：Markdown 编辑、保存与冲突**，下一阶段为 T09 版本历史、回收站与搜索。快速查看当前执行位置请见 [开发进度](docs/PROGRESS.md)；完整路线图见 [开发计划](docs/DEVELOPMENT-PLAN.md)，视觉规范见 [UI 配色规范](docs/engineering/UI-COLOR-SPEC.md)。

## 本地运行

1. 复制环境变量模板：`Copy-Item .env.example .env.local`。
2. 仅在本机的 `.env.local` 填入真实凭证；不要提交此文件。
3. 安装依赖：`pnpm install`。
4. 启动：`pnpm dev`。
5. 打开 `http://127.0.0.1:5173`。

开发服务器默认只绑定 `127.0.0.1`，不会暴露到局域网。

## 两台电脑共享数据

两台电脑都 clone 本仓库并配置自己的 `.env.local`。两边必须使用同一套 Turso 数据库与七牛云 Kodo Bucket 凭证；Git 仅同步代码，不同步文件数据。

## 数据库迁移

首次克隆或拉取包含新 migration 的提交后，在配置好 `TURSO_DATABASE_URL` 与 `TURSO_AUTH_TOKEN` 的 `.env.local` 中执行：

```bash
pnpm db:migrate
```

迁移可重复执行。仅当 Schema 有变更时，使用 `pnpm db:generate` 生成新的 SQL migration 并将其提交到 Git；不要手动修改远程表结构。

## 当前质量命令

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## 浏览器验收

首次运行浏览器验收时安装 Chromium：

```bash
pnpm exec playwright install chromium
```

在一个终端运行 `pnpm dev` 后，在另一个终端运行：

```bash
pnpm test:e2e
```

> 不要将 `INITIAL_ADMIN_PASSWORD`、Turso Token、七牛云密钥或 `NEXTAUTH_SECRET` 提交到 Git。
