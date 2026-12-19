import "server-only";

import { and, asc, desc, eq, isNull } from "drizzle-orm";

import { createDatabase } from "@/lib/db/client";
import { documentVersions, documents, imageActivities, imageCategories } from "@/lib/db/schema";
import { createPrivateDownloadUrl } from "@/lib/kodo/client";
import { invalidateOverviewCache } from "@/lib/overview/service";

export class ImageLibraryNotFoundError extends Error {}
export class ImageLibraryValidationError extends Error {}
export class ImageLibraryConflictError extends Error {}

export const IMAGE_CATEGORY_COLORS = ["#FAB283", "#9D7CD8", "#56B6C2", "#7FD88F", "#E06C75", "#E5C07B", "#C099FF"] as const;
export const MAX_IMAGE_NOTE_LENGTH = 500;
const MAX_CATEGORY_NAME_LENGTH = 24;

const activeImageScope = (userId: string) =>
  and(eq(documents.userId, userId), eq(documents.library, "images"), eq(documents.kind, "image"), isNull(documents.deletedAt));

export type ImageLibraryCategory = {
  color: string;
  createdAt: string;
  id: string;
  name: string;
  sortOrder: number;
};

export type ImageLibraryImage = {
  categoryId: string | null;
  createdAt: string;
  expiresAt: string;
  favorite: boolean;
  format: string;
  id: string;
  mimeType: string;
  name: string;
  note: string;
  sizeBytes: number;
  updatedAt: string;
  url: string;
};

function formatImageFormat(name: string, mimeType: string) {
  const extension = name.includes(".") ? name.split(".").pop()?.toUpperCase() : "";
  if (extension) return extension === "JPEG" ? "JPG" : extension;
  const subtype = mimeType.split("/")[1]?.toUpperCase();
  return subtype ? subtype : "IMG";
}

function normaliseCategoryName(name: unknown) {
  if (typeof name !== "string") throw new ImageLibraryValidationError("分类名称无效。");
  const value = name.trim();
  if (!value || value.length > MAX_CATEGORY_NAME_LENGTH || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new ImageLibraryValidationError("分类名称需为 1–24 个字符。");
  }
  return value;
}

function isUniqueConstraintError(error: unknown) {
  return error instanceof Error && /unique constraint failed/i.test(error.message);
}

export async function listImageLibrary(userId: string, limit?: number) {
  const database = createDatabase();
  const imageLimit = typeof limit === "number" && Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : undefined;
  const imageQuery = database
    .select({ document: documents, storageKey: documentVersions.storageKey })
    .from(documents)
    .innerJoin(documentVersions, eq(documents.currentVersionId, documentVersions.id))
    .where(activeImageScope(userId))
    .orderBy(desc(documents.createdAt));
  const [categoryRows, imageRows] = await Promise.all([
    database
      .select()
      .from(imageCategories)
      .where(eq(imageCategories.userId, userId))
      .orderBy(asc(imageCategories.sortOrder), asc(imageCategories.createdAt)),
    imageLimit ? imageQuery.limit(imageLimit) : imageQuery,
  ]);

  const categories: ImageLibraryCategory[] = categoryRows.map((row) => ({
    color: row.color,
    createdAt: row.createdAt.toISOString(),
    id: row.id,
    name: row.name,
    sortOrder: row.sortOrder,
  }));

  const images: ImageLibraryImage[] = await Promise.all(
    imageRows.map(async ({ document, storageKey }) => {
      const signed = await createPrivateDownloadUrl(storageKey);
      return {
        categoryId: document.imageCategoryId ?? null,
        createdAt: document.createdAt.toISOString(),
        expiresAt: signed.expiresAt,
        favorite: Boolean(document.imageFavorite),
        format: formatImageFormat(document.name, document.mimeType),
        id: document.id,
        mimeType: document.mimeType,
        name: document.name,
        note: document.imageNote ?? "",
        sizeBytes: document.sizeBytes,
        updatedAt: document.updatedAt.toISOString(),
        url: signed.url,
      };
    }),
  );

  return { categories, images };
}

export async function createImageCategory(userId: string, input: { color?: unknown; name?: unknown }) {
  const name = normaliseCategoryName(input.name);
  const database = createDatabase();
  const [existing] = await database
    .select({ id: imageCategories.id })
    .from(imageCategories)
    .where(and(eq(imageCategories.userId, userId), eq(imageCategories.name, name)))
    .limit(1);
  if (existing) throw new ImageLibraryConflictError("已有同名分类。");

  const existingRows = await database
    .select({ id: imageCategories.id, sortOrder: imageCategories.sortOrder })
    .from(imageCategories)
    .where(eq(imageCategories.userId, userId));
  const color = typeof input.color === "string" && /^#[0-9a-fA-F]{6}$/.test(input.color)
    ? input.color
    : IMAGE_CATEGORY_COLORS[existingRows.length % IMAGE_CATEGORY_COLORS.length];
  const createdAt = new Date();
  const category = {
    color,
    createdAt,
    id: crypto.randomUUID(),
    name,
    sortOrder: existingRows.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1,
    userId,
  };

  try {
    await database.insert(imageCategories).values(category);
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new ImageLibraryConflictError("已有同名分类。");
    throw error;
  }

  return {
    color: category.color,
    createdAt: category.createdAt.toISOString(),
    id: category.id,
    name: category.name,
    sortOrder: category.sortOrder,
  } satisfies ImageLibraryCategory;
}

export async function updateImage(
  userId: string,
  imageId: string,
  input: { categoryId?: unknown; favorite?: unknown; note?: unknown },
) {
  const database = createDatabase();
  const [image] = await database
    .select()
    .from(documents)
    .where(and(activeImageScope(userId), eq(documents.id, imageId)))
    .limit(1);
  if (!image) throw new ImageLibraryNotFoundError("图片不存在。");

  const changes: { imageCategoryId?: string | null; imageFavorite?: boolean; imageNote?: string } = {};
  let nextCategoryId: string | null | undefined;
  let nextCategoryName: string | null = null;
  let nextFavorite: boolean | undefined;
  let nextNote: string | undefined;

  if (Object.prototype.hasOwnProperty.call(input, "categoryId")) {
    if (input.categoryId === null) {
      nextCategoryId = null;
    } else if (typeof input.categoryId === "string") {
      const [category] = await database
        .select({ id: imageCategories.id, name: imageCategories.name })
        .from(imageCategories)
        .where(and(eq(imageCategories.userId, userId), eq(imageCategories.id, input.categoryId)))
        .limit(1);
      if (!category) throw new ImageLibraryValidationError("分类不存在。");
      nextCategoryId = category.id;
      nextCategoryName = category.name;
    } else {
      throw new ImageLibraryValidationError("分类参数无效。");
    }
    changes.imageCategoryId = nextCategoryId;
  }

  if (Object.prototype.hasOwnProperty.call(input, "favorite")) {
    if (typeof input.favorite !== "boolean") throw new ImageLibraryValidationError("收藏参数无效。");
    nextFavorite = input.favorite;
    changes.imageFavorite = input.favorite;
  }

  if (Object.prototype.hasOwnProperty.call(input, "note")) {
    if (typeof input.note !== "string") throw new ImageLibraryValidationError("备注参数无效。");
    if (input.note.length > MAX_IMAGE_NOTE_LENGTH) throw new ImageLibraryValidationError("备注最多 500 个字符。");
    nextNote = input.note;
    changes.imageNote = input.note;
  }

  const activities: Array<{ action: "category" | "favorite" | "note"; detail: string }> = [];
  if (nextCategoryId !== undefined && nextCategoryId !== (image.imageCategoryId ?? null)) {
    activities.push({ action: "category", detail: nextCategoryId === null ? "移出分类" : `加入「${nextCategoryName ?? "分类"}」` });
  }
  if (nextFavorite !== undefined && nextFavorite !== Boolean(image.imageFavorite)) {
    activities.push({ action: "favorite", detail: nextFavorite ? "收藏图片" : "取消收藏" });
  }
  if (nextNote !== undefined && nextNote !== (image.imageNote ?? "")) {
    activities.push({ action: "note", detail: "更新备注" });
  }

  if (Object.keys(changes).length === 0) throw new ImageLibraryValidationError("没有可更新的内容。");
  const changedAt = new Date();
  await database.transaction(async (transaction) => {
    await transaction
      .update(documents)
      .set(changes)
      .where(and(activeImageScope(userId), eq(documents.id, imageId)));
    for (const activity of activities) {
      await transaction.insert(imageActivities).values({
        action: activity.action,
        createdAt: changedAt,
        detail: activity.detail,
        documentId: image.id,
        documentName: image.name,
        id: crypto.randomUUID(),
        userId,
      });
    }
  });
  if (activities.length > 0) invalidateOverviewCache(userId);

  return {
    categoryId: nextCategoryId !== undefined ? nextCategoryId : (image.imageCategoryId ?? null),
    favorite: nextFavorite !== undefined ? nextFavorite : Boolean(image.imageFavorite),
    id: imageId,
    note: nextNote !== undefined ? nextNote : (image.imageNote ?? ""),
  };
}