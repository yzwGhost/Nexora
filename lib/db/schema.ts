import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const documentKinds = ["markdown", "pdf", "image"] as const;
export const documentLibraries = ["files", "images"] as const;
export type DocumentLibrary = (typeof documentLibraries)[number];

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(),
    avatarUrl: text("avatar_url"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [uniqueIndex("users_username_unique").on(table.username)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("sessions_user_expires_index").on(table.userId, table.expiresAt)],
);

export const folders = sqliteTable(
  "folders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => folders.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("folders_user_parent_index").on(table.userId, table.parentId)],
);

export const imageCategories = sqliteTable(
  "image_categories",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("image_categories_user_name_unique").on(table.userId, table.name),
    index("image_categories_user_order_index").on(table.userId, table.sortOrder),
  ],
);

export const documents = sqliteTable(
  "documents",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    folderId: text("folder_id").references(() => folders.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: documentKinds }).notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    library: text("library", { enum: documentLibraries }).notNull().default("files"),
    imageCategoryId: text("image_category_id").references(() => imageCategories.id, { onDelete: "set null" }),
    imageFavorite: integer("image_favorite", { mode: "boolean" }).notNull().default(false),
    imageNote: text("image_note").notNull().default(""),
    currentVersionId: text("current_version_id").references(
      (): AnySQLiteColumn => documentVersions.id,
      { onDelete: "set null" },
    ),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("documents_user_folder_index").on(table.userId, table.folderId),
    index("documents_user_active_updated_index").on(table.userId, table.deletedAt, table.updatedAt),
    index("documents_user_image_index").on(table.userId, table.kind, table.deletedAt, table.updatedAt),
  ],
);

export const imageActivityActions = ["category", "favorite", "note"] as const;

export const imageActivities = sqliteTable(
  "image_activities",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    documentName: text("document_name").notNull(),
    action: text("action", { enum: imageActivityActions }).notNull(),
    detail: text("detail").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("image_activities_user_created_index").on(table.userId, table.createdAt)],
);

export const documentVersions = sqliteTable(
  "document_versions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    storageKey: text("storage_key").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    contentHash: text("content_hash"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("document_versions_document_version_unique").on(table.documentId, table.versionNumber),
    uniqueIndex("document_versions_storage_key_unique").on(table.storageKey),
    index("document_versions_created_at_index").on(table.createdAt),
  ],
);

export const uploadIntents = sqliteTable(
  "upload_intents",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    documentId: text("document_id").notNull(),
    folderId: text("folder_id").references(() => folders.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: documentKinds }).notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    library: text("library", { enum: documentLibraries }).notNull().default("files"),
    expectedObjectKey: text("expected_object_key").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("upload_intents_document_unique").on(table.documentId),
    uniqueIndex("upload_intents_object_key_unique").on(table.expectedObjectKey),
    index("upload_intents_user_expires_index").on(table.userId, table.expiresAt),
  ],
);

export const markdownSearch = sqliteTable("markdown_search", {
  documentId: text("document_id")
    .primaryKey()
    .references(() => documents.id, { onDelete: "cascade" }),
  plainText: text("plain_text").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const storageCleanupQueue = sqliteTable(
  "storage_cleanup_queue",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull(),
    reason: text("reason").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [uniqueIndex("storage_cleanup_queue_key_unique").on(table.storageKey)],
);
