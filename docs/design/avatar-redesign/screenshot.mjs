import { chromium } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve("docs/design/avatar-redesign");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1520, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(dir, "index.html")).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
for (const id of ["board1", "board2", "board3"]) {
  const el = page.locator(`#${id}`);
  await el.screenshot({ path: path.join(dir, `scheme-${id.slice(-1)}.png`) });
}
await browser.close();
console.log("done");
