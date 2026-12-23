# Nexora

Nexora 是一个仅 Web 端的个人游戏空间。目前包含主页、仓库与家园三个入口，采矿玩法已经可用，种植与狩猎暂时为占位入口。

## 当前功能

- **主页**：沿用原概览页的双栏布局（左侧个人资料 + 右侧内容），提供采矿、种植、狩猎三个入口，并展示当前采矿倒计时与最近收获。
- **采矿**：点击采矿后弹窗选择时长（30 秒 / 1 分钟 / 5 分钟 / 15 分钟 / 30 分钟 / 1 小时），确认后自动开始倒计时。时间到达后自动结算，七种矿石（铁、铜、银、金、黑曜石、钻石、石英）各自随机获得 0~10 个，并直接累加到当前账号的仓库。
- **仓库**：用列表展示七种矿石的图标、名称、数量和最近入库时间。
- **家园**：预留页面，后续再扩展建筑、庭院和装饰玩法。

账号与登录体系保留，个人资料、头像、密码与登录状态管理仍可使用。原工作空间的文件、图片库、编辑器、搜索、回收站、上传与对象存储功能已删除。

## 页面与接口

- `/`：主页（需登录）
- `/warehouse`：仓库（需登录）
- `/homestead`：家园（需登录）
- `GET /api/game/mining`：读取采矿状态、仓库与最近收获（到点的任务会自动结算）
- `POST /api/game/mining`：开始采矿，请求体 `{ "durationSeconds": 30 }`，同一时间只能进行一场采矿

## 本地运行

1. 复制环境变量模板：`Copy-Item .env.example .env.local`。
2. 仅在本机的 `.env.local` 填入真实凭证；不要提交此文件。
3. 安装依赖：`pnpm install`。
4. 执行数据库迁移：`pnpm db:migrate`。
5. 启动：`pnpm dev`。
6. 打开 `http://127.0.0.1:5173`。

开发服务器默认只绑定 `127.0.0.1`。

## 数据库迁移

Schema 位于 `lib/db/schema.ts`，迁移文件位于 `drizzle/`。首次部署或拉取新的迁移后执行：

```bash
pnpm db:migrate
```

`0009_game_space` 会创建采矿任务与矿石库存表，并清理原工作空间遗留的文档、图片、回收站与搜索表。迁移可重复执行。仅当 Schema 有变更时，使用 `pnpm db:generate` 生成新的迁移并提交。

## 质量命令

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

浏览器验收（先启动 `pnpm dev`）：

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

> 不要将 `INITIAL_ADMIN_PASSWORD`、Turso Token 或 `NEXTAUTH_SECRET` 提交到 Git。
