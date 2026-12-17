import { chromium } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve("docs/design/avatar-redesign");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1520, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(dir, "v3.html")).href);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
for (const id of ["v3a", "v3b", "v3c"]) {
  await page.locator(`#${id}`).screenshot({ path: path.join(dir, `v3-${id.slice(-1) === "a" ? "default" : id.slice(-1) === "b" ? "hover" : "open"}.png`) });
}
await browser.close();
console.log("done");
