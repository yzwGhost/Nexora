import { expect, test } from "@playwright/test";

test.use({ screenshot: "off", trace: "off" });

test("loads local font faces without WOFF2 failures", async ({ page }) => {
  const fontFailures: { status: number; url: string }[] = [];
  const fontResources: string[] = [];

  page.on("response", (response) => {
    if (response.url().endsWith(".woff2")) {
      fontResources.push(response.url());
      if (response.status() >= 400) {
        fontFailures.push({ status: response.status(), url: response.url() });
      }
    }
  });

  await page.goto("/login");

  const fonts = await page.evaluate(async () => {
    const requested = [
      { css: '400 14px "Inter Variable"', text: "Nexora" },
      { css: '400 14px "Noto Sans SC Variable"', text: "个人数字工作空间" },
      { css: '400 14px "OpenMono"', text: "src/app/page.tsx 12 KB" },
      { css: 'italic 400 14px "OpenMono"', text: "const workspace = 'Nexora';" },
    ];

    await Promise.all(requested.map(({ css, text }) => document.fonts.load(css, text)));
    await document.fonts.ready;

    return {
      bodyFont: getComputedStyle(document.body).fontFamily,
      loaded: requested.map(({ css, text }) => document.fonts.check(css, text)),
      faces: [...document.fonts].map((face) => ({ family: face.family, status: face.status })),
    };
  });

  expect(fonts.bodyFont).toContain("Inter Variable");
  expect(fonts.loaded).toEqual([true, true, true, true]);
  expect(fonts.faces).toEqual(expect.arrayContaining([
    expect.objectContaining({ family: "OpenMono", status: "loaded" }),
    expect.objectContaining({ family: "Inter Variable", status: "loaded" }),
    expect.objectContaining({ family: "Noto Sans SC Variable", status: "loaded" }),
  ]));
  expect(fontFailures).toEqual([]);
  expect(fontResources.length).toBeGreaterThan(0);
  expect(fontResources.every((url) => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
});
