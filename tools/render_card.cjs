// Rasterises each layer of build/card.html into build/layers/<id>.png with a transparent
// background, plus build/preview.png with all layers on the paper. See tools/make_card.py.
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

(async () => {
  const root = path.resolve(__dirname, "..");
  fs.mkdirSync(path.join(root, "build/layers"), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 1350 }, deviceScaleFactor: 1 });
  await page.goto("file://" + path.join(root, "build/card.html"));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const ids = await page.evaluate(() => window.LAYERS);
  for (const id of ids) {
    await page.evaluate((id) => {
      document.querySelectorAll(".layer").forEach((l) => l.classList.toggle("on", l.id === "L-" + id));
    }, id);
    await page.screenshot({ path: path.join(root, `build/layers/${id}.png`), omitBackground: true });
  }
  await page.evaluate(() => {
    document.body.classList.add("all");
    document.querySelectorAll("#L-backtop,#L-backbottom").forEach((l) => l.remove());
  });
  await page.screenshot({ path: path.join(root, "build/preview.png") });
  await browser.close();
})();
