# 部署、安全与运营运行手册（实施契约）

本文件不代表已部署。T00 记录实际供应商与工具链证据，T29 形成经过验证的运行手册。用户批准产品设计不等于批准云消费、购买域名或执行生产操作。

## 1. 环境与凭证

| 配置 | 开发/测试 | 生产 |
|---|---|---|
| APP_ORIGIN | localhost 实际端口 | 正式 HTTPS 应用域名 |
| TURSO_DATABASE_URL / TURSO_AUTH_TOKEN | 独立测试库，或显式本地 SQLite adapter | 独立生产库、server-only |
| QINIU_ACCESS_KEY / QINIU_SECRET_KEY / QINIU_BUCKET / QINIU_REGION / QINIU_PRIVATE_BASE_URL | mock 或授权测试私有空间 | 正式私有标准空间与 HTTPS 私有域名 |
| SESSION_SECRET | 随机测试专用 | 32字节及以上随机，受控秘密管理 |
| APP_STORAGE_BUDGET_BYTES | 可降低进行测试 | 默认9000000000 |
| APP_MAX_UPLOAD_BYTES | 可降低 | 默认100000000 |
| APP_DAILY_READ_BUDGET_BYTES | 可降低 | 默认200000000 |
| TEST_ADAPTER | test 环境显式设置 | 必须禁用 |

不把密码放进环境模板或命令历史。管理员初始化和密码重置通过受控 CLI 隐藏输入；密码重置撤销所有会话。TLS、可信代理、服务器时间、CORS、Range、Content-Disposition、bucket 私有属性在 T00/T29 实测。禁止公开 bucket、临时域名当生产域名、HTTP、向第三方预览服务发送私有 URL。服务端 SDK 最小权限；浏览器只获得短期限定凭证。

## 2. 费用保护与发布门槛

公开参考资料（2026-12-14 核对；实际账户控制台为准）：
- Turso: https://turso.tech/pricing — 免费存储5GB；行读写等实际配额核验。应用数据库目标4GB；不假定云服务硬停机。
- 七牛免费额度: https://developer.qiniu.com/account/0-freequota — 免费条件、账户实名、实际可用量须在账户查看；不要将 CDN 回源免费额度解释成所有外网/HTTPS下载免费。
- 七牛 HTTPS 计费: https://developer.qiniu.com/faq/account-finance/12990-real-spending-detail-describe — HTTP 与 HTTPS CDN 计费不同，HTTPS 可能没有免费额度；以实际访问路径账单为准。
- 七牛上传策略: https://developer.qiniu.com/kodo/manual/put-policy — 验证 scope 精确 bucket:key、insertOnly、fsizeLimit、deadline。
- Vercel Hobby: https://vercel.com/docs/plans/hobby — 仅个人非商业用途；如用于商业创作/业务且不合规，不能使用 Hobby，另选合规托管。

预算包含已物理存在对象、派生图、回收站、待删除、预留；独立测试和其他同账户项目亦占供应商额度。应用内 70/80/90% 提示，达到预算拒绝新对象，允许查看和清理。每日200MB 是签名估算而非真实流量上限；重复 URL/Range/缓存可改变账单。手动大下载或完整备份超估算时显示费用提示并要求确认，自动预览停止。Turso 写失败保留本地草稿，禁止虚假已保存。云控制台启用可用告警、核验实际账单及地域、域名、证书/备案。发现未授权费用、额度不符或无法安全私有访问立即阻断生产上线。

## 3. 部署顺序

1. 完成 T00 并保存证据，选择符合条款的托管、区域和域名；若无凭证只进行本地开发。
2. 生产与预览环境隔离，预览不能访问生产 DB/bucket；创建资源前确认额度与费用，关闭自动升级/超额付费选项（如支持）。
3. `pnpm install --frozen-lockfile`；`pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e && pnpm build`。所有命令由 T01 创建脚本；保留输出。
4. 备份生产数据库及对象清单，执行兼容迁移 dry-run；在受控环境 `pnpm db:migrate`（T02 实现），禁止构建时或请求中迁移。初次部署才 `pnpm admin:bootstrap`，重复部署不重设密码。
5. 候选 Vercel: Next.js Node runtime，设置 server-only 环境变量，确认函数限制、Argon2、region 与所有直传能力；或使用 T29 生成的 Node 22 多阶段非 root Docker 镜像（根据 T00 调整版本），反向代理负责 TLS，日志脱敏。禁止 serverless 函数中转大对象或构建大 ZIP。
6. `pnpm deploy:check` 检查发布证据和配置；确认后才部署。安全 smoke：登录、匿名拒绝、小文件直传和读回、Markdown 双设备冲突、删除恢复、用量显示、维护重试、退出；删除测试资源并核对计费。
7. 更新版本和发布记录，记录 URL、commit、schema 版本、验证时间（不得记录秘密）。

## 4. 故障与回滚

- Turso 503/超限：停写/降低非必要写，保持 IndexedDB 草稿和导出能力；恢复后 CAS 重试，不覆盖云端。
- Kodo 503/欠费/签名问题：停发新 token，保留 reservation/任务，确认实际对象清单；不把未知占用置零。
- 孤儿对象/GC：冻结新预留，分页对账；未知外部对象只报告不删除；检查活跃、回收站、历史、派生、任务与备份引用。仅在删除确认后扣物理用量。
- 密钥泄漏：撤销/轮换、撤销 session、检查账单与日志，短签过期前仍可能有效；禁止依赖 CORS 当认证。
- 部署回滚：先判断 schema 是否向后兼容；兼容则回滚应用版本，不兼容优先前滚修复。数据回退需经用户确认并保存故障时点新数据；不要直接运行破坏性 down migration。
- 备份：每周手动下载至受控加密磁盘，导出报告必须完整且有校验；测试环境完成恢复演练。RPO 7天、RTO 2小时是小规模目标非保证。恢复默认独立目录；灾难恢复空库后核对数量、正文、blob 校验、历史、标签与回收站，再切换。

## 5. 运行记录与发布检查

执行者在 `docs/engineering/execution-log.md` 逐任务记录命令、真实输出、SHA、状态；`phase0-results.md` 记录外部探针；`acceptance-results.md` 记录 AC-01–31；`security-review.md` 记录威胁模型、修复与残余风险。禁止填写未经运行的 PASS。

- [ ] 真实 Turso 事务/CAS/FK/中文查询及备份能力验证。
- [ ] 私有 Kodo 正式 HTTPS、单 key 授权、超限、读回、Range、删除和实际账单验证。
- [ ] P0 与 P1 全部验收，AC-01–31 真实证据。
- [ ] 安全审查、依赖风险审查、跨浏览器和窄屏测试。
- [ ] 最终 UI 截图与批准设计比对，容量只在头像下拉/设置，顶部全宽，主体留白。
- [ ] 全量恢复演练、用量对账、维护作业及故障处置演练。
- [ ] 用户确认托管、正式域名与费用风险；无未处理的发布阻断。
