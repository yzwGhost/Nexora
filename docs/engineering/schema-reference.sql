-- Nexora V1.0 logical SQL reference; not a production migration.
-- Translate to Drizzle schema and verify equivalence on local SQLite + real Turso in T02.
-- All UUIDs generated server-side; UTC ms; 1 owner. Execute PRAGMA on each connection if supported; verify enforcement.
PRAGMA foreign_keys = ON;
CREATE TABLE users (
 id TEXT PRIMARY KEY, singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK(singleton=1),
 username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), token_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL,
 revoked_at INTEGER, device_label TEXT NOT NULL
);
CREATE INDEX sessions_owner_expiry ON sessions(owner_id,expires_at);
CREATE TABLE blobs (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), object_key TEXT NOT NULL UNIQUE,
 qiniu_etag TEXT, sha256_verified TEXT, size_bytes INTEGER NOT NULL CHECK(size_bytes>=0), mime_type TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('staging','ready','gc_pending','deleting','deleted')),
 created_at INTEGER NOT NULL, gc_after INTEGER, UNIQUE(owner_id,id)
);
CREATE TABLE resources (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), parent_id TEXT,
 kind TEXT NOT NULL CHECK(kind IN ('folder','document','file')), name TEXT NOT NULL, name_key TEXT NOT NULL,
 blob_id TEXT, mime_type TEXT, size_bytes INTEGER NOT NULL DEFAULT 0 CHECK(size_bytes>=0),
 resource_revision INTEGER NOT NULL DEFAULT 1 CHECK(resource_revision>=1),
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, delete_batch_id TEXT, purged_at INTEGER,
 UNIQUE(owner_id,id), FOREIGN KEY(owner_id,parent_id) REFERENCES resources(owner_id,id),
 FOREIGN KEY(owner_id,blob_id) REFERENCES blobs(owner_id,id),
 CHECK(parent_id IS NOT NULL OR (kind='folder' AND deleted_at IS NULL AND purged_at IS NULL)),
 CHECK(parent_id IS NULL OR parent_id<>id), CHECK(purged_at IS NULL OR deleted_at IS NOT NULL),
 CHECK((kind='file' AND (blob_id IS NOT NULL OR purged_at IS NOT NULL)) OR (kind<>'file' AND blob_id IS NULL)),
 CHECK(purged_at IS NULL OR blob_id IS NULL)
);
CREATE UNIQUE INDEX resources_root ON resources(owner_id) WHERE parent_id IS NULL;
CREATE UNIQUE INDEX resources_active_name ON resources(owner_id,parent_id,name_key) WHERE deleted_at IS NULL;
CREATE INDEX resources_tree ON resources(owner_id,parent_id,deleted_at,name_key,id);
CREATE INDEX resources_kind_time ON resources(owner_id,kind,deleted_at,updated_at,id);
CREATE INDEX resources_blob ON resources(owner_id,blob_id);
CREATE TABLE documents (
 resource_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, markdown TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1), updated_at INTEGER NOT NULL,
 UNIQUE(owner_id,resource_id), FOREIGN KEY(owner_id,resource_id) REFERENCES resources(owner_id,id)
);
CREATE TABLE document_versions (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, document_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 markdown TEXT NOT NULL, reason TEXT NOT NULL CHECK(reason IN ('auto','manual','restore','conflict')), pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)), created_at INTEGER NOT NULL,
 UNIQUE(owner_id,id), UNIQUE(document_id,revision), FOREIGN KEY(owner_id,document_id) REFERENCES documents(owner_id,resource_id)
);
CREATE INDEX versions_doc_time ON document_versions(document_id,created_at);
CREATE TABLE blob_derivatives (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, source_blob_id TEXT NOT NULL, derived_blob_id TEXT NOT NULL,
 variant TEXT NOT NULL CHECK(variant IN ('thumb480')), UNIQUE(source_blob_id,variant), UNIQUE(derived_blob_id),
 FOREIGN KEY(owner_id,source_blob_id) REFERENCES blobs(owner_id,id), FOREIGN KEY(owner_id,derived_blob_id) REFERENCES blobs(owner_id,id), CHECK(source_blob_id<>derived_blob_id)
);
CREATE TABLE tags (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, name_key TEXT NOT NULL, color TEXT,
 UNIQUE(owner_id,id), UNIQUE(owner_id,name_key)
);
CREATE TABLE resource_tags (
 owner_id TEXT NOT NULL, resource_id TEXT NOT NULL, tag_id TEXT NOT NULL, PRIMARY KEY(resource_id,tag_id),
 FOREIGN KEY(owner_id,resource_id) REFERENCES resources(owner_id,id), FOREIGN KEY(owner_id,tag_id) REFERENCES tags(owner_id,id) ON DELETE CASCADE
);
CREATE TABLE document_links (
 owner_id TEXT NOT NULL, document_id TEXT NOT NULL, target_resource_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('link','asset')),
 PRIMARY KEY(document_id,target_resource_id,kind), FOREIGN KEY(owner_id,document_id) REFERENCES documents(owner_id,resource_id) ON DELETE CASCADE,
 FOREIGN KEY(owner_id,target_resource_id) REFERENCES resources(owner_id,id)
);
CREATE INDEX links_target ON document_links(owner_id,target_resource_id);
CREATE TABLE version_assets (
 owner_id TEXT NOT NULL, version_id TEXT NOT NULL, target_resource_id TEXT NOT NULL, blob_id TEXT NOT NULL,
 PRIMARY KEY(version_id,target_resource_id), FOREIGN KEY(owner_id,version_id) REFERENCES document_versions(owner_id,id) ON DELETE CASCADE,
 FOREIGN KEY(owner_id,target_resource_id) REFERENCES resources(owner_id,id), FOREIGN KEY(owner_id,blob_id) REFERENCES blobs(owner_id,id)
);
CREATE INDEX version_assets_blob ON version_assets(owner_id,blob_id);
CREATE TABLE favorites (
 owner_id TEXT NOT NULL, resource_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(owner_id,resource_id), FOREIGN KEY(owner_id,resource_id) REFERENCES resources(owner_id,id)
);
CREATE TABLE recent_access (
 owner_id TEXT NOT NULL, resource_id TEXT NOT NULL, last_opened_at INTEGER NOT NULL, PRIMARY KEY(owner_id,resource_id), FOREIGN KEY(owner_id,resource_id) REFERENCES resources(owner_id,id)
);
CREATE TABLE pinned_folders (
 owner_id TEXT NOT NULL, resource_id TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0), PRIMARY KEY(owner_id,resource_id), FOREIGN KEY(owner_id,resource_id) REFERENCES resources(owner_id,id)
);
CREATE TABLE upload_tasks (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), parent_id TEXT NOT NULL, desired_name TEXT NOT NULL,
 object_key TEXT NOT NULL UNIQUE, declared_mime TEXT NOT NULL, reserved_bytes INTEGER NOT NULL CHECK(reserved_bytes>=0),
 status TEXT NOT NULL CHECK(status IN ('reserved','uploading','verifying','committed','cancelled','failed','cleanup','cleaned')),
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, idempotency_key TEXT NOT NULL, request_hash TEXT NOT NULL,
 result_resource_id TEXT, target_blob_id TEXT, derivative_source_id TEXT, UNIQUE(owner_id,idempotency_key),
 FOREIGN KEY(owner_id,parent_id) REFERENCES resources(owner_id,id), FOREIGN KEY(owner_id,result_resource_id) REFERENCES resources(owner_id,id),
 FOREIGN KEY(owner_id,target_blob_id) REFERENCES blobs(owner_id,id), FOREIGN KEY(owner_id,derivative_source_id) REFERENCES blobs(owner_id,id)
);
CREATE INDEX upload_expiry ON upload_tasks(owner_id,status,expires_at);
CREATE TABLE mutations (
 owner_id TEXT NOT NULL REFERENCES users(id), mutation_id TEXT NOT NULL, operation TEXT NOT NULL, request_hash TEXT NOT NULL,
 result_json TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(owner_id,mutation_id)
);
CREATE TABLE activity_logs (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, resource_id TEXT, created_at INTEGER NOT NULL, safe_metadata TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX activity_time ON activity_logs(owner_id,created_at);
CREATE TABLE user_settings (
 owner_id TEXT PRIMARY KEY REFERENCES users(id), settings_json TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE storage_usage (
 owner_id TEXT PRIMARY KEY REFERENCES users(id), physical_bytes INTEGER NOT NULL DEFAULT 0 CHECK(physical_bytes>=0),
 reserved_bytes INTEGER NOT NULL DEFAULT 0 CHECK(reserved_bytes>=0), updated_at INTEGER NOT NULL, reconciled_at INTEGER,
 drift_detected INTEGER NOT NULL DEFAULT 0 CHECK(drift_detected IN (0,1))
);
CREATE TABLE read_usage_daily (
 owner_id TEXT NOT NULL REFERENCES users(id), utc_day TEXT NOT NULL, estimated_bytes INTEGER NOT NULL CHECK(estimated_bytes>=0), signatures INTEGER NOT NULL CHECK(signatures>=0), PRIMARY KEY(owner_id,utc_day)
);
CREATE TABLE maintenance_jobs (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL, target_id TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','leased','done','failed')), attempts INTEGER NOT NULL DEFAULT 0,
 next_run_at INTEGER NOT NULL, lease_until INTEGER, lease_token TEXT, UNIQUE(owner_id,type,target_id)
);
CREATE INDEX maintenance_due ON maintenance_jobs(state,next_run_at);
CREATE TABLE auth_rate_limits (
 bucket_key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, failure_count INTEGER NOT NULL CHECK(failure_count>=0), blocked_until INTEGER
);
CREATE TABLE backup_jobs (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), mode TEXT NOT NULL CHECK(mode IN ('export','restore')),
 state TEXT NOT NULL CHECK(state IN ('preparing','ready','running','complete','incomplete','expired','failed')),
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, manifest_sha256 TEXT, report_json TEXT, UNIQUE(owner_id,id)
);
CREATE TABLE backup_job_blobs (
 owner_id TEXT NOT NULL, job_id TEXT NOT NULL, blob_id TEXT NOT NULL, PRIMARY KEY(job_id,blob_id),
 FOREIGN KEY(owner_id,job_id) REFERENCES backup_jobs(owner_id,id) ON DELETE CASCADE, FOREIGN KEY(owner_id,blob_id) REFERENCES blobs(owner_id,id)
);
CREATE TABLE backup_manifest_chunks (
 owner_id TEXT NOT NULL, job_id TEXT NOT NULL, seq INTEGER NOT NULL, payload_json TEXT NOT NULL, PRIMARY KEY(job_id,seq),
 FOREIGN KEY(owner_id,job_id) REFERENCES backup_jobs(owner_id,id) ON DELETE CASCADE
);
CREATE TABLE restore_id_map (
 owner_id TEXT NOT NULL, job_id TEXT NOT NULL, entity_kind TEXT NOT NULL, old_id TEXT NOT NULL, new_id TEXT NOT NULL, PRIMARY KEY(job_id,entity_kind,old_id),
 FOREIGN KEY(owner_id,job_id) REFERENCES backup_jobs(owner_id,id) ON DELETE CASCADE
);
-- P1 templates: keep ordinary documents in a designated templates folder; no separate data copy.
-- Search: choose FTS5 trigram only after remote validation; fallback escaped parameterized LIKE.
-- Cross-row invariants (active ancestors, depth, folder parent kind, document row kind, blob readiness,
-- reference checks and quota transitions) are enforced transactionally by domain services, not these CHECKs.
