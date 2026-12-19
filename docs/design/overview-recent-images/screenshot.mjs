import { chromium } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve("docs/design/overview-recent-images");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1520, height: 1320 }, deviceScaleFactor: 1.5 });
await page.goto(pathToFileURL(path.join(dir, "index.html")).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.locator(".thumb").nth(1).hover();
await page.waitForTimeout(260);
await page.locator(".board").screenshot({ path: path.join(dir, "recent-images.png") });
await browser.close();
console.log("saved overview-recent-images/recent-images.png");