import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("overview heatmap includes image uploads and activity feed merges image changes", async () => {
  const [service, types, view] = await Promise.all([
    readSource("lib/overview/service.ts"),
    readSource("lib/overview/types.ts"),
    readSource("components/workspace/overview-view.tsx"),
  ]);

  assert.match(service, /imageActivities/);
  assert.match(service, /const activityScope = and\(eq\(documents\.userId, userId\), isNull\(documents\.deletedAt\)\)/);
  assert.match(service, /\.from\(documentVersions\)[\s\S]*?\.where\(activityScope\)/);
  assert.match(service, /where\(and\(activityScope, gte\(documentVersions\.createdAt, yearStart\)/);
  assert.match(service, /from\(imageActivities\)/);
  assert.match(service, /innerJoin\(documents, eq\(imageActivities\.documentId, documents\.id\)\)/);
  assert.match(service, /\.where\(and\(eq\(imageActivities\.userId, userId\), eq\(documents\.userId, userId\), isNull\(documents\.deletedAt\)\)\)/);
  assert.match(service, /action: activity\.action/);
  assert.match(service, /detail: activity\.detail/);
  assert.match(service, /select min\(document_versions\.created_at\)/);
  assert.match(types, /OverviewActivityAction = "update" \| "category" \| "favorite" \| "note"/);
  assert.match(view, /<RecentImages \/>/);
  assert.match(view, /function formatActivityAction/);
  assert.match(view, /activity\.documentKind === "image" \? `\/images\?image=/);
  assert.match(view, /上传图片、编辑和创建文档都会计入活动/);
  assert.ok(view.indexOf("<RecentImages />") < view.indexOf("overview-heatmap-heading"));
});

test("image library updates log category, favorite and note activities", async () => {
  const [service, schema, migration] = await Promise.all([
    readSource("lib/images/service.ts"),
    readSource("lib/db/schema.ts"),
    readSource("drizzle/0008_image_activity.sql"),
  ]);

  assert.match(schema, /export const imageActivities = sqliteTable\(\s*"image_activities"/);
  assert.match(schema, /image_activities_user_created_index/);
  assert.match(migration, /CREATE TABLE `image_activities`/);
  assert.match(migration, /FOREIGN KEY \(`document_id`\) REFERENCES `documents`\(`id`\)/);
  assert.match(service, /transaction\.insert\(imageActivities\)/);
  assert.match(service, /action: "category"/);
  assert.match(service, /action: "favorite"/);
  assert.match(service, /action: "note"/);
  assert.match(service, /invalidateOverviewCache\(userId\)/);
});

test("recent images module loads limited image library results above heatmap", async () => {
  const [recent, view, route, service] = await Promise.all([
    readSource("components/workspace/recent-images.tsx"),
    readSource("components/workspace/overview-view.tsx"),
    readSource("app/api/images/route.ts"),
    readSource("lib/images/service.ts"),
  ]);

  assert.match(recent, /fetch\(`\/api\/images\?limit=\$\{RECENT_IMAGE_LIMIT\}`/);
  assert.match(recent, /RECENT_IMAGE_LIMIT = 6/);
  assert.match(recent, /最近图片/);
  assert.match(recent, /href="\/images"/);
  assert.match(recent, /\/images\?image=\$\{encodeURIComponent\(image\.id\)\}/);
  assert.match(recent, /还没有图片/);
  assert.match(recent, /grid-cols-6/);
  assert.match(recent, /aspect-square/);
  assert.match(recent, /group-hover:opacity-100/);
  assert.doesNotMatch(recent, /aspect-\[4\/3\]/);
  assert.doesNotMatch(recent, /sm:grid-cols-3/);
  assert.match(view, /import \{ RecentImages \} from "@\/components\/workspace\/recent-images"/);
  assert.match(route, /searchParams\.get\("limit"\)/);
  assert.match(service, /listImageLibrary\(userId: string, limit\?: number\)/);
  assert.match(service, /Math\.min\(limit, 100\)/);
});