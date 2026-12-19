import "server-only";

import { createDatabaseClient } from "@/lib/db/client";

export class SearchValidationError extends Error {}

export type SearchFolder = { id: string; name: string; parentId: string | null };
export type SearchDocument = {
  id: string;
  name: string;
  kind: "image" | "markdown" | "pdf";
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
  folderId: string | null;
  match: "name";
};

export async function searchWorkspace(userId: string, rawQuery: string) {
  const query = rawQuery.trim();
  if (!query) return { documents: [], folders: [], query: "" };
  if (query.length > 200) throw new SearchValidationError("搜索关键词过长。");
  const client = createDatabaseClient();
  const escapedQuery = query.replace(/[\\%_]/g, (character) => `\\${character}`);
  const pattern = `%${escapedQuery}%`;
  const [folderResult, nameResult] = await Promise.all([
    client.execute({ args: [userId, pattern], sql: "SELECT id, name, parent_id FROM folders WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\' ORDER BY name LIMIT 50" }),
    client.execute({ args: [userId, pattern], sql: "SELECT id, name, kind, mime_type, size_bytes, updated_at, folder_id FROM documents WHERE user_id = ? AND deleted_at IS NULL AND library = 'files' AND name LIKE ? ESCAPE '\\' ORDER BY name LIMIT 50" }),
  ]);
  const folders: SearchFolder[] = folderResult.rows.map((row) => ({ id: String(row.id), name: String(row.name), parentId: row.parent_id ? String(row.parent_id) : null }));
  const documents: SearchDocument[] = nameResult.rows.map((row) => ({
    folderId: row.folder_id ? String(row.folder_id) : null,
    id: String(row.id),
    kind: String(row.kind) as SearchDocument["kind"],
    match: "name",
    mimeType: String(row.mime_type),
    name: String(row.name),
    sizeBytes: Number(row.size_bytes),
    updatedAt: new Date(Number(row.updated_at)).toISOString(),
  }));
  return { documents, folders, query };
}
