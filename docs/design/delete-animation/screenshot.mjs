import { chromium } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve("docs/design/delete-animation");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 780 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(dir, "index.html")).href);
await page.evaluate(() => document.fonts.ready);
const times = [0, 0.15, 0.35, 0.58, 0.8, 1];
const labels = ["0% · 待删除","18% · 向上拱起并拉长","38% · 整体弯曲变形","58% · 卷向垃圾桶上方","80% · 在桶口上方变细","100% · 从垃圾桶正上方吸入"];
for (let i = 0; i < times.length; i++) {
  await page.evaluate((t) => window.renderAt(t), times[i]);
  await page.waitForTimeout(60);
  await page.locator("#stage").screenshot({ path: path.join(dir, "frame-" + i + ".png") });
}
const cards = times.map(function (_, i) {
  return '<div class="card"><img src="frame-' + i + '.png"><div class="cap">' + labels[i] + '</div></div>';
}).join("");
const gridHtml = '<!doctype html><html><head><meta charset="utf-8"><style>' +
  'body{margin:0;padding:26px;background:#050505;color:#eee;font-family:"Inter","Microsoft YaHei",sans-serif}' +
  'h1{margin:0 0 18px;font-size:22px}' +
  '.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}' +
  '.card{border:1px solid #2C2C2C;border-radius:14px;overflow:hidden;background:#0A0A0A}' +
  '.card img{display:block;width:100%;height:auto}' +
  '.cap{padding:10px 14px;font-size:13px;color:#FAB283;border-top:1px solid #202020}' +
  '</style></head><body><h1>删除拉长吸入动画 · 动作分解</h1><div class="grid">' + cards + '</div></body></html>';
const gridPage = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2 });
await gridPage.setContent(gridHtml);
await gridPage.waitForLoadState("networkidle");
await gridPage.screenshot({ path: path.join(dir, "storyboard.png"), fullPage: true });
await browser.close();
console.log("done");
