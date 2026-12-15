# Nexora Lite 设计文档

> 个人工作空间 · 精简版
>
> 日期:2026-12-15 ｜ 状态:已批准(2026-12-15)
>
> 本文取代 2026-12-14 的 V1.0 完整设计(该设计搁置,不作为实施依据)。工作区中旧文件的删除状态与本设计无关,不予处理。

## 01 意图与背景

单个用户自用的 Web 个人工作空间:存放文件、文档(PDF、Markdown)、图片,并能在网页里编写 Markdown。数据全部在云端共享(Turso + 七牛云 Kodo),**没有域名、不使用托管平台**:两台电脑各自 `git clone` 仓库、本地启动 Next.js,访问同一份云端数据。

为什么精简:旧 V1.0 范围过大(知识库、素材库、收藏、版本历史等),个人工具优先简单可靠。为什么本地运行:无域名、无服务器预算,本机 localhost 即应用服务器,托管费用与合规问题不存在。

## 02 目标 / 非目标 / 反目标

**目标**
- 单账号密码登录,两台电脑浏览器均可使用,共享同一份云端数据。**同步语义:刷新可见**——切换页面或手动刷新即看到最新;不做轮询、SSE 或任何推送。编辑并发由 revision CAS 保护(§06)。
- 多级目录管理文件:上传、下载、重命名、移动、删除(回收站可恢复)。
- Markdown 在线创作:源码 + 实时预览,自动保存,阅读模式。
- 图片网格缩略图与原图查看;PDF 浏览器内置预览。
- 按文件名搜索;查看存储用量。
- 凭证不离开服务器;文件不公开;并发编辑不静默覆盖。

**非目标(本版不做)**
- 知识库/双向链接/标签/收藏/最近访问/工作台首页。
- 富文本编辑器、版本历史、整包备份导出、文件夹上传、批量操作。
- 多人协作、公开注册、分享链接、移动端适配优化、离线模式、端到端加密。
- Office 在线编辑、音视频转码、任意格式在线预览。

**反目标(即使功能可用也算失败)**
- 两台电脑先后保存同一文档时,后者静默覆盖前者。
- 七牛密钥、Turso token 出现在浏览器端或 git 仓库中。
- 私人文件可被未登录访问,或 Kodo 空间为公开。
- 大文件上传/下载整体读入内存。
- 依赖七牛测试域名(约 30 天回收)的任何链路。

## 03 约束

- 无自有域名 → 不能使用七牛私有下载域名;采用七牛 **S3 兼容端点**(`s3.<region>.qiniucs.com`),用 AK/SK 签名读写,无需域名。此兼容性需在实施前用真实 Bucket 探针验证(见 §10)。
- Turso 免费额度(官方页面:5 GB 存储、500M 行读/月、10M 行写/月)足够纯文本与元数据;Markdown 正文存 Turso。
- Kodo 存储有免费额度,**外网下行流量按量计费**(约几毛钱/GB 量级,以控制台账单为准);个人小规模费用低但不为零。
- 运行环境:两台 Windows 电脑,Node ≥ 22,pnpm;应用默认只绑定 localhost。
- 单用户规模:文件数千级、目录深度 ≤ 32、单文件默认上限 200 MB(可配置)。

## 04 方案比较与决策

| 方案 | 说明 | 取舍 |
|---|---|---|
| A 全链路本地服务器中转(已选) | 浏览器 ⇄ 本地 Next.js ⇄ Kodo S3 端点 / Turso | 一条链路、密钥不出服务器、无 CORS/token/域名问题;文件多走一跳 localhost(回环,损耗可忽略),需流式转发 |
| B 上传直传七牛 + 下载中转 | 浏览器持上传凭证直传 up.qiniup.com | 上传少一跳,但两套链路、CORS 与 token 签发复杂度;本机场景收益小 |
| C 沿用旧 V1.0 完整设计 | 范围大、已批准 | 与本次精简诉求不符,搁置 |

用户已确认选 A。以下技术决定随 A 一并提出并经用户确认:Markdown 正文存 Turso(TEXT 列);并发保存用 revision CAS。

## 05 架构总览

```
浏览器(两台电脑)
   │ http://localhost:3000
   ▼
本地 Next.js(App Router,模块化单体)
   ├─ Route Handlers:认证 / 目录 / 上传下载 / 文档保存 / 搜索 / 用量
   ├─ libSQL client ──HTTPS──▶ Turso(远程共享库)
   └─ S3 SDK(AWS v4 签名)──HTTPS──▶ 七牛 S3 端点(私有 Bucket)
```

- 上传:浏览器 multipart POST → 本地 API → 流式 PutObject / 分片上传到 Kodo。
- 下载/预览:浏览器 GET → 本地 API → S3 GetObject 流式转发(透传 Range,支持 PDF 拖动)。
- 缩略图:上传时服务器用 sharp 生成 WebP 缩略图(最长边 400px),作为独立对象存 Kodo;网格视图读缩略图,点开读原图。非图片文件不做缩略图。(实施者注:此为设计决定,替代早期"七牛 URL 缩放参数"设想——S3 端点不保证支持 imageView2。)
- Kodo 对象 key 使用不可变 UUID(`files/<uuid>`、`thumbs/<uuid>.webp`),与文件名/目录解耦;重命名、移动不触碰对象。本版**没有"替换已有文件内容"功能**:上传只创建新文件,同名冲突报错;对象在彻底删除时清理。
- Markdown 正文不进 Kodo,直接存 Turso,保存即事务更新。
- **上传 `.md` 导入为可编辑文档**:扩展名 `.md`/`.markdown`、≤2 MB 且为有效 UTF-8 的上传文件,导入为 `kind='markdown'` 节点(正文入 Turso,不产生 Kodo 对象);不满足条件的按普通文件存储。此为设计决定。
- **编辑器插图**:工具栏上传与粘贴截图自动上传;图片作为普通文件节点存入根目录自动创建的 `Assets` 文件夹(首次使用时创建),正文以站内相对 URL `/api/nodes/<id>/content` 引用,预览与阅读均需登录会话。删除文档不连带删除被引用图片;失效引用在预览中显示为破图,不做引用计数。

## 06 数据模型(Turso / libSQL)

单库,Drizzle ORM + 迁移文件。核心表:

```sql
users      -- 单行:id, username, password_hash(argon2id), created_at
sessions   -- id, token_hash, created_at, expires_at, last_seen_at
nodes      -- 统一资源表:
           --   id UUID PK
           --   parent_id REFERENCES nodes(id),根目录 parent_id NULL(唯一,不可删/移)
           --   kind: 'folder' | 'file' | 'markdown'
           --   name, name_key(Unicode NFC + 大小写折叠)
           --   mime, size(字节,markdown 为正文 UTF-8 字节数)
           --   kodo_key, thumb_key(仅 file)
           --   content TEXT(仅 markdown)
           --   revision INTEGER(仅 markdown,每次保存 +1)
           --   deleted_at(软删除,NULL 为活跃)
           --   created_at, updated_at
```

- 部分唯一索引:`(parent_id, name_key) WHERE deleted_at IS NULL`,同目录活跃重名拒绝。
- 外键约束开启;目录移动在事务内检查归属与循环,深度 ≤ 32。
- 文件名规范化:NFC;禁止空名、控制字符、`/`、`\`、`.`、`..`;≤ 255 UTF-8 字节。
- Markdown 保存 CAS:`UPDATE nodes SET content=?, revision=revision+1, updated_at=? WHERE id=? AND revision=? AND deleted_at IS NULL`;`rowsAffected=0` → 返回 409。
- **冲突处置(设计决定)**:收到 409 后自动保存立即暂停,显示冲突横幅与对方最新内容;用户三选一——「保留我的版本」(基于服务端最新 revision 显式覆盖,属用户明确操作,不违反反目标)、「采用对方版本」(丢弃本地草稿,载入对方内容)、或手动合并后保存。恢复自动保存仅发生在成功保存之后。
- 删除:文件夹软删除递归标记子树;**回收站只列出删除根**(子节点不单独出现)。恢复时校验原位置重名(冲突则要求改名);**原父目录已不存在(已删或已彻底清除)时恢复到根目录**(设计决定)。彻底删除文件夹级联永久销毁整棵子树,确认对话框必须显示将销毁的文件/文件夹数量;彻底删除事务删行 + 尽力删 Kodo 对象(失败记录待清理,不阻塞)。
- 首次初始化:迁移后若无 users 行,用环境变量 `NEXORA_INITIAL_PASSWORD` 创建账号并建根目录;之后该变量可移除。

## 07 页面与交互

**视觉方向(用户指定色板,设计图已按色板出稿)**:仅 Dark Mode。用户给定的设计令牌:

| Token | Hex | 用途 |
|---|---|---|
| background | #0A0A0A | 全局背景 |
| foreground | #EEEEEE | 主文字 |
| primary | #FAB283 | 主按钮、当前 Tab、文件夹图标、Logo |
| accent | #9D7CD8 | 有限语义强调(图片类型徽标、代码等) |
| muted | #808080 | 次级文字、占位符 |
| success | #7FD88F | 成功状态(如保存成功) |
| warning | #F5A742 | 警告状态(如冲突提示) |
| error | #E06C75 | 错误状态、PDF 徽标 |
| info | #56B6C2 | 信息提示 |

中性派生值(设计决定,色板未给出):面板 `#141414`、浮层 `#1C1C1C`、细边框 `#2C2C2C`。平面风格:1px 细边框、8px 圆角,无渐变、无玻璃拟态、无重阴影。

**布局(用户指定)**:顶部导航栏全视口宽、左右不留白;正文内容容器居中,宽屏左右留白 150–200px。设计图:`nexora-lite-files-ui.png`(同目录,文件页)。布局骨架:顶部导航(文件 / 回收站 / 设置)+ 居中内容容器,无工作台首页。

| 路由 | 页面 | 要点 |
|---|---|---|
| /login | 登录 | 居中 ≤400px 表单;失败限流(内存计数即可);未登录访问一律回登录 |
| /files | 文件(主页) | 左侧目录树(可折叠)+ 右侧列表/网格切换;面包屑;工具栏:新建文件夹、新建文档、上传、名称搜索、排序;行操作:重命名/移动/下载/删除;图片网格用缩略图,点击弹层看原图;PDF 点击弹层内嵌预览;其他文件点击下载 |
| /doc/[id] | 文档阅读/编辑 | 默认阅读(正文 ≤760px 居中,GFM 渲染);编辑切换为源码(CodeMirror 6)+ 实时预览分栏;工具栏上传/粘贴插图(§05);自动保存(停顿 2s 或失焦),显示保存状态;冲突横幅按 §06 处置;Ctrl+S 立即保存 |
| /trash | 回收站 | 列表:名称、原位置、删除时间;恢复 / 彻底删除 |
| /settings | 设置 | 存储用量(Kodo 对象字节合计 + Turso 估算)、修改密码、退出登录 |

- 搜索:当前目录及全局按文件名 LIKE(参数化、限定活跃行、分页);不搜正文(留待后续)。
- 移动:对话框选目标目录。上传:多选文件、进度条;同名冲突报错不覆盖。
- 窄屏(<768px)目录树变抽屉,核心操作可达即可,不做深度移动优化。

## 08 API 概览(Route Handlers,前缀 /api)

全部要求登录会话 Cookie(httpOnly、SameSite=Lax);错误统一 JSON。

- `POST /api/auth/login` / `POST /api/auth/logout` / `POST /api/auth/password`
- `GET /api/nodes?parent=&q=`(列表/搜索)、`POST /api/nodes`(建文件夹/文档)、`PATCH /api/nodes/:id`(重命名/移动)、`DELETE /api/nodes/:id`(软删)
- `GET /api/tree`(目录树)
- `POST /api/upload`(multipart,流式入 Kodo;图片同步生成缩略图;符合条件的 `.md` 导入为可编辑文档,见 §05)
- `GET /api/nodes/:id/content`(流式下载/预览,透传 Range;`?disposition=inline|attachment`)
- `GET /api/nodes/:id/thumb`
- `GET /api/doc/:id`(含 content、revision)、`PUT /api/doc/:id`(带 revision 的 CAS 保存)
- `GET /api/trash`、`POST /api/trash/:id/restore`、`DELETE /api/trash/:id`
- `GET /api/usage`

## 09 本地运行与配置

- `.env`(不入库,提供 `.env.example`):`TURSO_DATABASE_URL`、`TURSO_AUTH_TOKEN`、`KODO_ACCESS_KEY`、`KODO_SECRET_KEY`、`KODO_BUCKET`、`KODO_REGION`、`NEXORA_INITIAL_PASSWORD`(仅首次)。
- 两台电脑使用同一组云端凭证;启动:`pnpm install` → `pnpm db:migrate` → `pnpm dev`(或 `build` + `start`),默认监听 127.0.0.1:3000。
- 会话有效期默认 30 天;修改密码使全部会话失效。
- 数据可迁移性:文件可逐个下载,Markdown 可下载 `.md` 原文;不做整包导出(非目标)。

## 10 实施前验证闸门(真实云探针)

沿用旧 Phase 0 的纪律:以下各项在一次性测试资源上实测通过前,对应功能不得视为可用;探针脚本与结果入库。

1. **Kodo S3 兼容端点**(独立私有测试 Bucket,总量 ≤5 MB 一次性对象):SDK PutObject / GetObject / Range / Delete;匿名直连拒绝;确认端点域名与签名版本;记录实际状态码与耗时;清理探针对象。
2. **Turso 远程**(独立可丢弃测试库):双连接并发 CAS、外键、事务回滚、部分唯一索引、中文 LIKE;确认免费额度计量方式。
3. **费用核对**:控制台确认 Kodo 下行流量计费路径与 Turso 计划;结果记录,不假设零费用。
4. sharp 在两台 Windows + Node 22 环境安装运行正常(原生依赖)。

任何一项不通过的降级路径:S3 端点不可用 → 回到用户决策(自有域名或改存储),不降级为公开 Bucket / HTTP;Turso CAS 不通过 → 阻断文档编辑上线。

## 11 留给实施者的决定

- 具体依赖版本(Next.js / React / Drizzle / CodeMirror / sharp / AWS SDK)与项目脚手架结构。
- 分片上传阈值与并发数、自动保存防抖细节、限流参数。
- 缩略图尺寸/质量微调、UI 组件拆分与样式实现。
- 测试策略细节(单测 + 集成;云探针独立命令)。