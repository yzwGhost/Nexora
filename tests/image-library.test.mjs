import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("image library schema and migration add categories and per-image metadata", async () => {
  const schema = await readSource("lib/db/schema.ts");
  const migration = await readSource("drizzle/0006_image_library.sql");
  const journal = JSON.parse(await readSource("drizzle/meta/_journal.json"));

  assert.match(schema, /imageCategories = sqliteTable\(\s*"image_categories"/);
  assert.match(schema, /uniqueIndex\("image_categories_user_name_unique"\)/);
  assert.match(schema, /imageCategoryId: text\("image_category_id"\)/);
  assert.match(schema, /imageFavorite: integer\("image_favorite"/);
  assert.match(schema, /imageNote: text\("image_note"\)/);
  assert.match(schema, /documents_user_image_index/);
  assert.match(migration, /CREATE TABLE `image_categories`/);
  assert.match(migration, /ALTER TABLE `documents` ADD `image_category_id`/);
  assert.match(migration, /ALTER TABLE `documents` ADD `image_favorite`/);
  assert.match(migration, /ALTER TABLE `documents` ADD `image_note`/);
  assert.ok(journal.entries.some((entry) => entry.tag === "0006_image_library"));
});

test("image library service scopes queries to the authenticated user and validates ownership", async () => {
  const service = await readSource("lib/images/service.ts");

  assert.match(service, /eq\(imageCategories\.userId, userId\)/);
  assert.match(service, /eq\(documents\.userId, userId\)/);
  assert.match(service, /eq\(documents\.kind, "image"\)/);
  assert.match(service, /isNull\(documents\.deletedAt\)/);
  assert.match(service, /innerJoin\(documentVersions/);
  assert.match(service, /createPrivateDownloadUrl/);
  assert.match(service, /createImageCategory/);
  assert.match(service, /ImageLibraryConflictError/);
  assert.match(service, /updateImage/);
  assert.match(service, /and\(eq\(imageCategories\.userId, userId\), eq\(imageCategories\.id, input\.categoryId\)\)/);
  assert.match(service, /MAX_IMAGE_NOTE_LENGTH/);
});

test("image library APIs require a session and return no-store responses", async () => {
  const [listRoute, categoryRoute, updateRoute] = await Promise.all([
    readSource("app/api/images/route.ts"),
    readSource("app/api/images/categories/route.ts"),
    readSource("app/api/images/[imageId]/route.ts"),
  ]);

  for (const route of [listRoute, categoryRoute, updateRoute]) assert.match(route, /requireRouteUser/);
  assert.match(listRoute, /Cache-Control/);
  assert.match(listRoute, /no-store/);
  assert.match(listRoute, /listImageLibrary\(user\.id, limit\)/);
  assert.match(categoryRoute, /createImageCategory\(user\.id/);
  assert.match(categoryRoute, /ImageLibraryConflictError/);
  assert.match(updateRoute, /updateImage\(user\.id, imageId/);
  assert.match(updateRoute, /ImageLibraryNotFoundError/);
});

test("image library view implements masonry, categories, large preview and upload", async () => {
  const view = await readSource("components/workspace/images-view.tsx");
  const css = await readSource("app/globals.css");
  const shell = await readSource("components/workspace/workspace-shell.tsx");

  assert.match(view, /"use client"/);
  assert.match(view, /fetch\("\/api\/images"/);
  assert.match(view, /library-masonry/);
  assert.match(view, /library-lightbox/);
  assert.match(view, /所属分类/);
  assert.match(view, /新建分类/);
  assert.match(view, /上传图片/);
  assert.match(view, /\/api\/uploads/);
  assert.match(view, /\/api\/images\/categories/);
  assert.match(view, /\/api\/images\/\$\{imageId\}/);
  assert.match(view, /链接已复制/);
  assert.match(view, /移到回收站/);
  assert.match(view, /onDoubleClick/);
  assert.match(view, /添加图片/);
  assert.match(view, /library-tile-add/);
  assert.match(view, /选择图片加入/);
  assert.match(view, /library-picker-grid/);
  assert.match(view, /addImagesToPickedCategory/);
  assert.match(view, /isSelectionMode/);
  assert.match(view, /deleteSelectedImages/);
  assert.match(view, /已将 .* 张图片移到回收站/);
  assert.match(css, /\.library-selection-bar/);
  assert.match(css, /\.library-picker-card/);
  assert.match(view, /multiple/);
  assert.match(view, /Array\.from\(event\.currentTarget\.files/);
  assert.match(view, /uploadImageFile/);
  assert.match(view, /已上传 \$\{uploadedCount\} 张图片/);
  assert.match(css, /\.library-masonry\s*\{[^}]*column-count:\s*5/);
  assert.match(css, /\.library-lightbox/);
  assert.match(css, /\.library-tile:hover/);
  assert.match(css, /\.workspace-shell\.is-images \.workspace-content/);
  assert.match(shell, /isImages/);
  assert.match(shell, /"is-images"/);
});