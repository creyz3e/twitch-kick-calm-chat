// Draws the PNG icons from design/icon.svg.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const svg = readFileSync("design/icon.svg", "utf8");
const browser = await chromium.launch();
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  // The Chrome Web Store wants 16 px of empty space around the 128 px icon.
  const padding = size === 128 ? 16 : 0;
  await page.setContent(`<style>body{margin:${padding}px}svg{display:block;width:${size - 2 * padding}px}</style>${svg}`);
  await page.screenshot({ path: `static/icons/${size}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
