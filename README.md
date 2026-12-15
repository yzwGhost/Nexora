# Nexora

Nexora 是一个仅 Web 端的个人数字工作空间，用于管理 Markdown、PDF 和图片。

当前仓库处于 **T00：工程初始化** 阶段。完整路线图见 [开发计划](docs/DEVELOPMENT-PLAN.md)，视觉规范见 [UI 配色规范](docs/engineering/UI-COLOR-SPEC.md)。

## 本地运行

1. 复制环境变量模板：`Copy-Item .env.example .env.local`。
2. 仅在本机的 `.env.local` 填入真实凭证；不要提交此文件。
3. 安装依赖：`pnpm install`。
4. 启动：`pnpm dev`。
5. 打开 `http://127.0.0.1:3000`。

开发服务器默认只绑定 `127.0.0.1`，不会暴露到局域网。

## 两台电脑共享数据

两台电脑都 clone 本仓库并配置自己的 `.env.local`。两边必须使用同一套 Turso 数据库与七牛云 Kodo Bucket 凭证；Git 仅同步代码，不同步文件数据。

## 当前质量命令

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

> 不要将 `INITIAL_ADMIN_PASSWORD`、Turso Token、七牛云密钥或 `NEXTAUTH_SECRET` 提交到 Git。
