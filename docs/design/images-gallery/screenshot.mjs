import { chromium } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve("docs/design/images-gallery");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1020 }, deviceScaleFactor: 1.5 });
await page.goto(pathToFileURL(path.join(dir, "index.html")).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(900);

// 1. default waterfall with a hovered tile
await page.locator(".tile").nth(2).hover();
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(dir, "gallery.png") });

// 2. category filter state
await page.locator(".chip[data-cat=wallpaper]").click();
await page.waitForTimeout(700);
await page.mouse.move(24, 520);
await page.screenshot({ path: path.join(dir, "category.png") });

// 3. lightbox preview state
await page.locator(".tile").first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(dir, "preview.png") });

await browser.close();
console.log("screenshots written to", dir);