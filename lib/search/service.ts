import "server-only";

import { createDatabaseClient } from "@/lib/db/client";

export const SEARCH_FTS_MIN_LENGTH = 3;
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
  match: "content" | "name";
  snippet?: string;
};

function makeSnippet(text: string, query: string) {
  const lowerText = text.toLowerCase();
  const index = lowerText.indexOf(query.toLowerCase());
  if (index < 0) return text.slice(0, 160);
  const start = Math.max(0, index - 60);
  const end = Math.min(text.length, index + query.length + 100);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

export async function searchWorkspace(userId: string, rawQuery: string) {
  const query = rawQuery.trim();
  if (!query) return { documents: [], folders: [], query: "" };
  if (query.length > 200) throw new SearchValidationError("搜索关键词过长。");
  const client = createDatabaseClient();
  try {
    const escapedQuery = query.replace(/[\\%_]/g, (character) => `\\${character}`);
    const pattern = `%${escapedQuery}%`;
    const [folderResult, nameResult] = await Promise.all([
      client.execute({ args: [userId, pattern], sql: "SELECT id, name, parent_id FROM folders WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\' ORDER BY name LIMIT 50" }),
      client.execute({ args: [userId, pattern], sql: "SELECT id, name, kind, mime_type, size_bytes, updated_at, folder_id FROM documents WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\' ORDER BY name LIMIT 50" }),
    ]);
    const folders: SearchFolder[] = folderResult.rows.map((row) => ({ id: String(row.id), name: String(row.name), parentId: row.parent_id ? String(row.parent_id) : null }));
    const documents = new Map<string, SearchDocument>();
    for (const row of nameResult.rows) {
      const id = String(row.id);
      documents.set(id, { folderId: row.folder_id ? String(row.folder_id) : null, id, kind: String(row.kind) as SearchDocument["kind"], match: "name", mimeType: String(row.mime_type), name: String(row.name), sizeBytes: Number(row.size_bytes), updatedAt: new Date(Number(row.updated_at)).toISOString() });
    }

    const contentSql = "SELECT d.id, d.name, d.kind, d.mime_type, d.size_bytes, d.updated_at, d.folder_id, markdown_search.plain_text FROM markdown_search JOIN documents d ON d.id = markdown_search.document_id";
    const fallbackSql = `${contentSql} WHERE d.user_id = ? AND d.deleted_at IS NULL AND instr(lower(markdown_search.plain_text), lower(?)) > 0 LIMIT 50`;
    let contentRows: Array<Record<string, unknown>> = [];
    if (query.length >= SEARCH_FTS_MIN_LENGTH) {
      try {
        const phrase = `"${query.replace(/"/g, '""')}"`;
        const result = await client.execute({ args: [phrase, userId], sql: `${contentSql} JOIN markdown_fts ON markdown_fts.document_id = markdown_search.document_id WHERE markdown_fts MATCH ? AND d.user_id = ? AND d.deleted_at IS NULL LIMIT 50` });
        contentRows = result.rows as Array<Record<string, unknown>>;
      } catch {
        const result = await client.execute({ args: [userId, query], sql: fallbackSql });
        contentRows = result.rows as Array<Record<string, unknown>>;
      }
    } else {
      const result = await client.execute({ args: [userId, query], sql: fallbackSql });
      contentRows = result.rows as Array<Record<string, unknown>>;
    }

    for (const row of contentRows) {
      const id = String(row.id);
      const existing = documents.get(id);
      const snippet = makeSnippet(String(row.plain_text), query);
      if (existing) {
        documents.set(id, { ...existing, snippet });
      } else {
        documents.set(id, { folderId: row.folder_id ? String(row.folder_id) : null, id, kind: String(row.kind) as SearchDocument["kind"], match: "content", mimeType: String(row.mime_type), name: String(row.name), sizeBytes: Number(row.size_bytes), snippet, updatedAt: new Date(Number(row.updated_at)).toISOString() });
      }
    }

    return { documents: [...documents.values()], folders, query };
  } finally {
    client.close();
  }
}
