import { chromium } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve("docs/design/overview-github-layout");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1520, height: 1220 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(dir, "index.html")).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(350);
await page.locator(".page").screenshot({ path: path.join(dir, "overview.png") });
await browser.close();
console.log("done");
