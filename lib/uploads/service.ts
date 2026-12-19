import "server-only";

import { and, eq, gt } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents, uploadIntents, type DocumentLibrary } from "@/lib/db/schema";
import { ALLOWED_MIME_TYPES, buildObjectKey, createUploadCredentialForKey, getStoredObjectBytes, getStoredObjectMetadata, MAX_UPLOAD_BYTES, UPLOAD_TOKEN_TTL_SECONDS } from "@/lib/kodo/client";
import { assertNameIsAvailable, assertParentIsAvailable } from "@/lib/metadata/service";
import { invalidateOverviewCache } from "@/lib/overview/service";

const acceptedFiles = {
  "application/pdf": { extensions: [".pdf"], kind: "pdf" },
  "image/png": { extensions: [".png"], kind: "image" },
  "image/jpeg": { extensions: [".jpg", ".jpeg"], kind: "image" },
  "image/webp": { extensions: [".webp"], kind: "image" },
  "image/gif": { extensions: [".gif"], kind: "image" },
  "text/markdown": { extensions: [".md", ".markdown"], kind: "markdown" },
} as const;

type AcceptedMimeType = keyof typeof acceptedFiles;
type UploadInput = { name: unknown; parentId?: unknown; mimeType: unknown; sizeBytes: unknown; library?: unknown };
type ValidUploadInput = {
  name: string;
  parentId: string | null;
  mimeType: AcceptedMimeType;
  sizeBytes: number;
  kind: (typeof acceptedFiles)[AcceptedMimeType]["kind"];
  library: DocumentLibrary;
};

export class UploadValidationError extends Error {}
export class UploadNotFoundError extends Error {}
export class UploadConflictError extends Error {}

function fileExtension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

function isStoredMimeTypeCompatible(expectedMimeType: string, storedMimeType: string) {
  const normalizedStoredMimeType = storedMimeType.split(";", 1)[0]?.trim().toLowerCase();
  if (normalizedStoredMimeType === expectedMimeType) return true;
  return expectedMimeType === "text/markdown" && (normalizedStoredMimeType === "text/plain" || normalizedStoredMimeType === "text/x-markdown" || normalizedStoredMimeType === "application/octet-stream");
}

async function validateStoredMarkdown(key: string, expectedSizeBytes: number) {
  const bytes = await getStoredObjectBytes(key, expectedSizeBytes);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new UploadConflictError("Markdown 文件不是有效的 UTF-8 文本。");
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) throw new UploadConflictError("Markdown 文件包含无效的控制字符。");
}

async function getStoredObjectMetadataWithRetry(key: string) {
  let lastError: unknown;
  for (const delayMilliseconds of [0, 150, 350]) {
    if (delayMilliseconds) await new Promise((resolve) => setTimeout(resolve, delayMilliseconds));
    try {
      return await getStoredObjectMetadata(key);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("无法确认已上传对象。");
}

export function validateUploadInput(input: UploadInput): ValidUploadInput {
  if (typeof input.name !== "string" || typeof input.mimeType !== "string" || typeof input.sizeBytes !== "number" || !Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1 || input.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new UploadValidationError("文件信息无效。");
  }
  if (input.parentId !== undefined && input.parentId !== null && typeof input.parentId !== "string") throw new UploadValidationError("文件夹信息无效。");
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType as (typeof ALLOWED_MIME_TYPES)[number])) throw new UploadValidationError("不支持的文件类型。");
  const accepted = acceptedFiles[input.mimeType as AcceptedMimeType];
  if (!accepted || !accepted.extensions.includes(fileExtension(input.name) as never)) throw new UploadValidationError("文件扩展名与类型不匹配。");
  const library = input.library === undefined ? "files" : input.library;
  if (library !== "files" && library !== "images") throw new UploadValidationError("文件库类型无效。");
  if (library === "images" && accepted.kind !== "image") throw new UploadValidationError("图片库仅支持上传图片。");
  if (library === "images" && input.parentId !== undefined && input.parentId !== null) throw new UploadValidationError("图片库不支持文件夹。");
  return { kind: accepted.kind, library, mimeType: input.mimeType as AcceptedMimeType, name: input.name.trim(), parentId: input.parentId ?? null, sizeBytes: input.sizeBytes };
}

export async function createUploadIntent(userId: string, input: UploadInput) {
  const upload = validateUploadInput(input);
  if (!upload.name || /[\\/\u0000]/.test(upload.name) || upload.name.length > 255) throw new UploadValidationError("文件名无效。");
  await assertParentIsAvailable(userId, upload.parentId);
  await assertNameIsAvailable(userId, upload.name, upload.parentId, undefined, upload.library);

  const documentId = crypto.randomUUID();
  const intentId = crypto.randomUUID();
  const expectedObjectKey = buildObjectKey(userId, documentId, 1, upload.mimeType);
  const credential = createUploadCredentialForKey({ key: expectedObjectKey, mimeType: upload.mimeType, sizeBytes: upload.sizeBytes });
  const now = new Date();
  const expiresAt = new Date(now.getTime() + UPLOAD_TOKEN_TTL_SECONDS * 1000);
  await createDatabase().insert(uploadIntents).values({ createdAt: now, documentId, expectedObjectKey, expiresAt, folderId: upload.parentId, id: intentId, kind: upload.kind, library: upload.library, mimeType: upload.mimeType, name: upload.name, sizeBytes: upload.sizeBytes, userId });
  return { credential, intentId };
}

export async function completeUploadIntent(userId: string, input: { intentId: unknown; key: unknown; sizeBytes: unknown }) {
  if (typeof input.intentId !== "string" || typeof input.key !== "string" || !Number.isSafeInteger(input.sizeBytes)) throw new UploadValidationError("上传回调无效。");
  const database = createDatabase();
  const [intent] = await database.select().from(uploadIntents).where(and(eq(uploadIntents.id, input.intentId), eq(uploadIntents.userId, userId), gt(uploadIntents.expiresAt, new Date()))).limit(1);
  if (!intent) throw new UploadNotFoundError("上传已过期或不存在。");

  const expectedPrefix = `nexora/${userId}/${intent.documentId}/versions/`;
  if (!intent.expectedObjectKey.startsWith(expectedPrefix) || input.key !== intent.expectedObjectKey || !input.key.startsWith(expectedPrefix) || input.sizeBytes !== intent.sizeBytes) {
    throw new UploadConflictError("上传对象校验失败。");
  }
  const storedObject = await getStoredObjectMetadataWithRetry(intent.expectedObjectKey);
  if (storedObject.sizeBytes !== intent.sizeBytes || !isStoredMimeTypeCompatible(intent.mimeType, storedObject.mimeType)) throw new UploadConflictError("已上传文件与预期信息不匹配。");
  if (intent.mimeType === "text/markdown") await validateStoredMarkdown(intent.expectedObjectKey, intent.sizeBytes);
  await assertParentIsAvailable(userId, intent.folderId);
  await assertNameIsAvailable(userId, intent.name, intent.folderId, undefined, intent.library);

  const now = new Date();
  const versionId = crypto.randomUUID();
  const document = { createdAt: now, currentVersionId: null, deletedAt: null, folderId: intent.folderId, id: intent.documentId, kind: intent.kind, library: intent.library, mimeType: intent.mimeType, name: intent.name, sizeBytes: intent.sizeBytes, updatedAt: now, userId };
  await database.transaction(async (transaction) => {
    await transaction.insert(documents).values(document);
    await transaction.insert(documentVersions).values({ contentHash: null, createdAt: now, documentId: document.id, id: versionId, sizeBytes: intent.sizeBytes, storageKey: intent.expectedObjectKey, versionNumber: 1 });
    await transaction.update(documents).set({ currentVersionId: versionId, updatedAt: now }).where(and(eq(documents.id, document.id), eq(documents.userId, userId)));
    await transaction.delete(uploadIntents).where(and(eq(uploadIntents.id, intent.id), eq(uploadIntents.userId, userId)));
  });
  invalidateOverviewCache(userId);
  return { ...document, currentVersionId: versionId };
}
