# API v1 · 工程契约

规范来源：`../superpowers/specs/2026-12-14-nexora-design.md`。本文件补足实现默认值，不改变产品范围。统一 `/api/v1`；JSON UTF-8，Zod strict；camelCase DTO、数据库 snake_case；时间 UTC epoch ms，字节整数（安全整数），UUID 字符串。除登录外全鉴权；登录也检查 Origin、限流；变更请求使用同源 Origin + 与 session 绑定的 CSRF token（登录先校验 Origin 和 JSON Content-Type）。私有页面/API 使用 `Cache-Control: private, no-store`，不允许静态生成私人页面。GET 不产生业务变更；session touch 节流可作为基础设施副作用。禁止从客户端接收 ownerId、objectKey 作为授权来源。未认证 401；非本人/不存在/已删除在普通视图一律 404；禁止泄露资源名称。

## 共同类型

```ts
type ID = string; // UUID
type ResourceKind = 'folder'|'document'|'file';
type ResourceSummary = { id:ID; parentId:ID|null; kind:ResourceKind; name:string; mimeType:string|null; sizeBytes:number; updatedAt:number; resourceRevision:number };
type FolderNode = { id:ID; name:string; hasChildren:boolean };
type Page<T> = { items:T[]; nextCursor:string|null };
type AccountSummary = { id:ID; username:string };
type DocumentDto = { resource:ResourceSummary; markdown:string; revision:number; updatedAt:number };
type UsageSummary = { physicalBytes:number; reservedBytes:number; budgetBytes:number; updatedAt:number; reconciledAt:number|null; logicalBytes:number; trashBytes:number; derivativeBytes:number; estimatedReadBytesToday:number; readBudgetBytes:number; driftDetected:boolean; databaseBytes:number|null; databaseMeasuredAt:number|null };
type SaveState = 'clean'|'dirty'|'saving'|'offline'|'error'|'conflict';
type Sort = 'name'|'updatedAt'|'sizeBytes'|'kind';
type ConflictPolicy = 'error'|'keepBoth'|'skip'|'replace';
type Mutation = {mutationId:ID};
type APIError = {error:{code:string;message:string;requestId:string;details?:unknown}};
```

游标包含排序值、ID、文件夹排序分组及规范化过滤条件摘要；验证归属和过滤条件，不允许任意 SQL；排序键由白名单映射。默认 limit 50，素材 60，最大 100，游标非快照，刷新时允许重排且客户端按 ID 去重。批量最多 200 项，逐项事务、逐项幂等（子 ID 持久化生成），返回 `{items:[{id,ok,result?,error?}]}`。资源详情可附 path、tags、favorite；不返回 object key、永久 token。上传 init 和短期读取例外只返回最小临时凭证，禁止记录。

## 路由表

以下路径均相对 `/api/v1`。成功 200；创建可 201，重复同 mutation 返回原结果；无内容统一 200 `{ok:true}`。所有危险操作除明确确认外要求最新 revision；状态异常返回 409。

| 方法与路径 | 输入 | 成功输出 / 规则 |
|---|---|---|
| POST /auth/login | username,password | AccountSummary + csrfToken；Set-Cookie；统一错误 |
| GET /auth/me | 无 | AccountSummary + csrfToken；启动时校验 |
| POST /auth/logout | 无 | ok；撤销本会话并清 cookie |
| GET /auth/sessions | 无 | Page<{id,deviceLabel,createdAt,lastSeenAt,expiresAt,current}> |
| DELETE /auth/sessions/:id | 无 | ok；可撤销其他设备，当前设备同 logout |
| POST /auth/sessions/revoke-others | 无 | {revokedCount} |
| GET /resources | parentId（省略取 root），kind?,cursor?,limit?,sort?,direction?,foldersFirst?,q?,scope? | Page<ResourceSummary>；scope=children/documents/assets/trash；trash 单独投影删除批次顶层；普通仅活跃 |
| GET /resources/tree | parentId? | FolderNode[]，仅直接子目录，懒加载 |
| POST /resources | parentId,name,kind=folder/document,markdown?,mutationId | ResourceSummary；文档初始 revision=1；文件走上传 |
| GET /resources/:id | 无 | ResourceSummary + path,tags,favorite |
| PATCH /resources/:id | name?,parentId?,resourceRevision,mutationId | ResourceSummary；拒绝循环及重名 |
| POST /resources/:id/copy | parentId,name,resourceRevision,mutationId | ResourceSummary；普通文件共享 ready blob，文档独立复制；不支持目录复制 |
| POST /resources/batch | action,items:[{id,resourceRevision,mutationId}],params | 逐项结果；move/trash/restore/tag/favorite/copy；无整批原子承诺 |
| POST /resources/:id/trash | resourceRevision,mutationId | {id,deleteBatchId} |
| POST /resources/:id/restore | parentId?,conflictPolicy=error/keepBoth,resourceRevision,mutationId | ResourceSummary；原父不可用时明确选新父 |
| POST /resources/:id/purge | confirm:true,resourceRevision,mutationId | {id,pendingGc:true}；引用阻止 409 REFERENCED；先 tombstone 再 GC |
| GET /documents/:id | 无 | DocumentDto |
| PUT /documents/:id | markdown,baseRevision,mutationId | DocumentDto；409 REVISION_CONFLICT details={current:DocumentDto}；不返回或写入别人的内容 |
| GET /documents/:id/versions | cursor?,limit? | Page<{id,revision,reason,pinned,createdAt}> |
| GET /documents/:id/versions/:vid | 无 | {id,revision,markdown,createdAt}；历史附件需按 version 解析 |
| POST /documents/:id/versions | baseRevision,pinned,mutationId | {id,revision}；相同 revision 复用并可提升 pinned |
| DELETE /documents/:id/versions/:vid | confirm:true,mutationId | ok；解除历史保护，安排 GC |
| POST /documents/:id/versions/:vid/restore | baseRevision,mutationId | DocumentDto；创建新 revision，恢复前快照 |
| GET /documents/:id/backlinks | cursor? | Page<ResourceSummary>；仅当前活跃引用 |
| POST /uploads/init | parentId,name,sizeBytes,mimeType,mutationId,sourceBlobResourceId? | {taskId,token,key,expiresAt,uploadHost}；限定 bucket:key + insertOnly + fsizeLimit；派生上传需源文件且 variant=thumb480 |
| GET /uploads/:id | 无 | {taskId,status,expiresAt,resultResourceId?}；不返回旧 token |
| POST /uploads/:id/complete | conflictPolicy?,targetResourceId?,targetRevision?,parentId?,name? | {resource:ResourceSummary} 或 {derivativeId}；task ID 天然幂等，重名决策可在未提交时更新；提交后同结果 |
| POST /uploads/:id/retry | 无 | {taskId,token,key,expiresAt,uploadHost}；只续同 key，事务延长 expiresAt；若已存在先 complete，禁止覆盖 |
| POST /uploads/:id/cancel | 无 | {status}；仅标记取消，预留不立即释放 |
| POST /resources/:id/access | variant=original/thumb480,purpose=preview/download/backup,versionId?,confirmEstimatedCost? | {url,expiresAt,sizeBytes,mimeType}；默认 5 分钟，流媒体 15 分钟；历史 versionId 必须真实引用；费用提示后才允许人工超估算 |
| GET /search | q,kind?,tagId?,parentId?,from?,to?,favorite?,cursor?,limit? | Page<{resource:ResourceSummary,snippet:string}>；普通文本摘要、客户端高亮 |
| GET /tags | cursor? | Page<{id,name,color}> |
| POST /tags | name,color?,mutationId | {id,name,color} |
| PATCH /tags/:id | name?,color?,mutationId | 同上 |
| DELETE /tags/:id | mutationId | ok |
| PUT /resources/:id/tags | tagIds,resourceRevision,mutationId | ResourceSummary；原子替换关联 |
| GET /favorites, /recent, /pinned | cursor? | Page<ResourceSummary> |
| POST /favorites, /recent, /pinned | resourceId,position? | ok；recent touch 5 分钟内合并，pinned 仅 folder |
| DELETE /favorites/:id, /pinned/:id | 无 | ok |
| GET /home | 无 | {recentEdited:ResourceSummary[],recentOpened:ResourceSummary[],favorites:ResourceSummary[],pinned:ResourceSummary[],activity:Activity[]}；8/12/8/8/10 上限 |
| GET /usage | 无 | UsageSummary；真实统计时间，未知值为 null 而非 0 |
| GET /settings | 无 | Settings DTO（预算、每文件限制、编辑模式、排序、版本保留、预览偏好；不含密钥/主题） |
| PATCH /settings | 明确白名单字段,mutationId | Settings DTO；降低预算不删除数据，超过新上限仅阻新增 |
| GET /activity | cursor? | Page<{id,action,resourceId,createdAt,safeMetadata}> |
| POST /maintenance/run | confirm:true | {processed,remaining,errors}；有界批次，不接受任意对象 key |
| POST /backup/manifest | includeTrash,includeVersions,mutationId | {jobId,state,expiresAt}；一致快照和 blob pin |
| GET /backup/manifest/:jobId | cursor? | Page<ManifestChunk> + state,expiresAt；每页序列号固定 |
| POST /backup/:jobId/blob/:blobId/access | confirmEstimatedCost? | 短签名；仅该有效任务 pin 的对象 |
| POST /backup/:jobId/finish | report,manifestSha256,mutationId | {state:complete/incomplete}；校验覆盖及长度/校验报告；释放 pin |
| POST /backup/restore | manifestHeader,mode=isolated/empty,mutationId | {jobId,state}；空工作空间校验，不覆盖 |
| POST /backup/restore/:jobId/chunks | seq,payload,sha256,mutationId | {acceptedSeq}；限长/校验/幂等 |
| POST /backup/restore/:jobId/objects/:blobId/init | sizeBytes,sha256,mutationId | Upload grant；恢复专用任务，成功后只关联 staging blob，不创建可见文件 |
| POST /backup/restore/:jobId/objects/:blobId/complete | taskId,mutationId | {verified,blobId}；服务端校验 stat；SHA-256 由导入客户端流式验证并在报告注明信任边界，禁止据此跨对象去重 |
| POST /backup/restore/:jobId/commit | confirm:true,mutationId | {state,rootId,report}；原子发布，失败保持隔离并可重试；超规模提前阻止 |
| POST /backup/:jobId/cancel | confirm:true | {state}；释放 pin、安排 staging GC；上传过期规则仍适用 |

上传派生需 `variant:'thumb480'`；同 source + variant 唯一，重复完成返回已有关联，新未使用 blob 进入 GC。备份 ManifestChunk 为版本化严格 schema：seq、resources/documents/versions/blobs/links/tags/favorites/pinned/settings，按类型分块，单请求最多 1 MiB（含 envelope；超大 Markdown 单独分片），导出 metadata 上限默认 64 MiB；超限提示先缩小范围/清理版本或由用户确认调整；不尝试无限大事务。原始内容哈希不是恶意文件检测。恢复只接受本地用户选定文件，禁止服务端任意 URL 下载。

## 错误与重试

400 INVALID_INPUT / INVALID_CURSOR；401 UNAUTHENTICATED / INVALID_CREDENTIALS；403 CSRF / FORBIDDEN；404 NOT_FOUND；409 NAME_CONFLICT / REVISION_CONFLICT / QUOTA_EXCEEDED / INVALID_STATE / REFERENCED / MUTATION_MISMATCH / COST_CONFIRMATION_REQUIRED；413 TOO_LARGE；429 RATE_LIMITED；503 DEPENDENCY_UNAVAILABLE / USAGE_RECONCILIATION_REQUIRED。429/503 可附 Retry-After；重试只复用同 mutationId 与原 payload；永不自动重试非幂等请求。客户端遇 401 停止写入、保留草稿，重新登录同账户才恢复。签名不可放进 mutation result_json；init 重试按 task id 重新生成有限授权而不增加预留。
