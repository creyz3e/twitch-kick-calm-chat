// Makes the Chrome Web Store images in store/, with made-up chat. Run "npm run build" first.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
mkdirSync("store", { recursive: true });
const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  viewport: { width: 380, height: 560 },
  deviceScaleFactor: 2,
  colorScheme: "dark",
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const html = readFileSync("tests/e2e/pages/twitch.html", "utf8").replaceAll("640px", "560px").replace('class="chat-badge" src="https://www.twitch.tv/blink.gif"', 'class="chat-badge" src="https://www.twitch.tv/badge.gif"')
  .replaceAll("here before the extension", "good evening everyone");
await context.route(/^https:/, (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === "/badge.gif") return route.fulfill({ path: "static/icons/48.png", contentType: "image/png" });
  if (pathname.endsWith(".gif")) return route.fulfill({ path: "tests/e2e/pages/star.gif", contentType: "image/gif" });
  return route.fulfill({ body: html, contentType: "text/html" });
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
const BASE = { enabled: true, rate: 0, theme: "dark", font: "atkinson", fontSize: 17, spacing: 6, highlights: ["sam"] };

const BUSY = [":HYPE: :HYPE: :HYPE: :HYPE:", "LETS GOOOOO", ":HYPE:", "lets gooooooo", "that jump was so clean", ":HYPE: :HYPE:", "LETS GOOO", "first time here, what game is this?",
  ":HYPE: :HYPE: :HYPE:", "how did they survive that", "LETS GOOOOOO", "@sam did you see that", ":HYPE:", "clip it", "clip it", "the music fits so well", ":HYPE: :HYPE:", "lets goooo"];
const QUIET = ["that jump was so clean", ":HYPE: :HYPE: :HYPE:", "first time here, what game is this?", "LETS GOOOO", "lets gooooooo", "@sam did you see that", "the music fits so well", "clip it", "how did they survive that"];

async function chat(settings, lines) {
  await worker.evaluate((s) => chrome.storage.sync.set(s), { ...BASE, ...settings });
  const page = await context.newPage();
  await page.goto("https://www.twitch.tv/somestreamer");
  await page.waitForTimeout(400);
  await page.evaluate((all) => {
    document.querySelectorAll(".chat-line__message").forEach((row) => row.remove());
    const names = ["mossy_otter", "pixelfern", "nightbus", "tofu_knight", "lanternfish", "quietstorm", "breadmaker"];
    const colors = ["rgb(100, 149, 237)", "rgb(255, 127, 80)", "rgb(255, 105, 180)", "rgb(60, 179, 113)", "rgb(180, 130, 255)"];
    all.forEach((line, i) => window.add(names[i % 7], line, { color: colors[(i * 3) % 5] }));
  }, lines);
  await page.waitForTimeout(700);
  const image = await page.screenshot();
  await page.close();
  return image;
}

async function popup(settings) {
  await worker.evaluate((s) => chrome.storage.sync.set(s), { ...BASE, rate: 3, ...settings });
  const page = await context.newPage();
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  await page.waitForTimeout(400);
  const image = await page.screenshot();
  await page.close();
  return image;
}

const data = (file, type) => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const src = (image) => `data:image/png;base64,${image.toString("base64")}`;
const css = `
  @font-face { font-family: Calm; src: url(${data("dist/fonts/atkinson-hyperlegible-400.woff2", "font/woff2")}); }
  @font-face { font-family: Calm; font-weight: 700; src: url(${data("dist/fonts/atkinson-hyperlegible-700.woff2", "font/woff2")}); }
  * { box-sizing: border-box; margin: 0; }
  body { width: 1280px; height: 800px; overflow: hidden; background: #d5ebe5; color: #10312c; font: 26px/1.35 Calm; }
  h1 { font-size: 52px; line-height: 1.1; letter-spacing: -0.01em; }
  img { display: block; border-radius: 12px; }
  figcaption { margin-bottom: 12px; font-weight: 700; }
  .top { padding: 48px 80px 0; }
  .top h1 { text-align: center; }
  .row { display: flex; justify-content: center; gap: 48px; margin-top: 32px; }
  .side { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 72px; height: 100%; padding: 0 104px; }
  .side p { margin-top: 20px; max-width: 22em; }
`;
const canvas = await (await chromium.launch()).newPage({ viewport: { width: 1280, height: 800 } });
async function compose(name, body, size = { width: 1280, height: 800 }) {
  await canvas.setViewportSize(size);
  await canvas.setContent(`<style>${css}</style>${body}`);
  await canvas.evaluate(() => document.fonts.ready);
  await canvas.waitForTimeout(150);
  await canvas.screenshot({ path: `store/${name}.png` });
}
const figure = (caption, image, width) => `<figure><figcaption>${caption}</figcaption><img src="${src(image)}" width="${width}"></figure>`;

await compose("1-before-after", `<div class="top"><h1>Twitch and Kick chat you can read</h1><div class="row">
  ${figure("Original chat", await chat({ enabled: false }, BUSY), 400)}${figure("Calm Chat", await chat({}, BUSY), 400)}</div></div>`);
await compose("2-settings", `<div class="side"><div><h1>Set it up your way</h1><p>Pick how emotes behave, how fast messages arrive and how they look. The sample chat changes as you go.</p></div>
  <img src="${src(await popup({ fontSize: 15, spacing: 5 }))}" width="432"></div>`);
await compose("3-fonts-and-themes", `<div class="top"><h1>Fonts and themes for tired eyes</h1><div class="row">
  ${figure("OpenDyslexic, light", await chat({ font: "opendyslexic", theme: "light", fontSize: 16 }, QUIET), 344)}${figure("Atkinson, dark", await chat({}, QUIET), 344)}${figure("Large, high contrast", await chat({ theme: "contrast", fontSize: 24 }, QUIET), 344)}</div></div>`);
await compose("promo-small", `<body style="width:440px;height:280px;background:#0f3b35;display:grid;place-items:center"><img src="${data("static/icons/icon.svg", "image/svg+xml")}" width="190" style="border-radius:0;filter:brightness(1.35)"></body>`, { width: 440, height: 280 });
await canvas.context().browser().close();
await context.close();
