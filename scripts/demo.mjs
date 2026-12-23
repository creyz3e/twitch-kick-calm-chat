// Records the README images with made-up chat. Run "npm run build" first.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dist = path.resolve("dist");
const frames = mkdtempSync(path.join(tmpdir(), "calm-chat-"));
const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  viewport: { width: 380, height: 560 },
  deviceScaleFactor: 1.5,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
await context.route(/^https:/, (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === "/badge.gif") return route.fulfill({ path: path.resolve("static/icons/48.png"), contentType: "image/png" });
  if (pathname.endsWith(".gif")) return route.fulfill({ path: path.resolve("tests/e2e/pages/star.gif"), contentType: "image/gif" });
  return route.fulfill({ body: readFileSync("tests/e2e/pages/twitch.html", "utf8").replaceAll("640px", "560px").replace('class="chat-badge" src="https://www.twitch.tv/blink.gif"', 'class="chat-badge" src="https://www.twitch.tv/badge.gif"'), contentType: "text/html" });
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
const configure = (change) => worker.evaluate((c) => chrome.storage.sync.set(c), change);

const open = async (enabled) => {
  await configure({ enabled, rate: 2, highlights: ["sam"] });
  const page = await context.newPage();
  await page.goto("https://www.twitch.tv/somestreamer");
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const names = ["mossy_otter", "pixelfern", "nightbus", "tofu_knight", "lanternfish", "quietstorm", "breadmaker"];
    const colors = ["rgb(100, 149, 237)", "rgb(255, 127, 80)", "rgb(255, 105, 180)", "rgb(60, 179, 113)", "rgb(180, 130, 255)"];
    const lines = [":HYPE: :HYPE: :HYPE: :HYPE:", ":HYPE:", "LETS GOOOOO", "lets gooooooo", "that jump was so clean", ":HYPE: :HYPE:", "LETS GOOO",
      "first time here, what game is this?", ":HYPE:", "how did they survive that", "LETS GOOOOOO", "@sam did you see that", ":HYPE: :HYPE: :HYPE:", "clip it", "clip it", "the music fits so well"];
    let i = 0;
    setInterval(() => {
      window.add(names[i % 7], lines[i % lines.length], { color: colors[(i * 3) % 5] });
      i++;
    }, 90);
  });
  return page;
};

// Chrome slows down background tabs, so each half is recorded on its own.
for (const [name, enabled] of [["before", false], ["after", true]]) {
  const page = await open(enabled);
  await page.waitForTimeout(2500);
  for (let i = 0; i < 48; i++) {
    const due = page.waitForTimeout(125);
    await page.screenshot({ path: `${frames}/${name}-${String(i).padStart(3, "0")}.png` });
    await due;
  }
  await page.close();
}
const popup = await context.newPage();
for (const colorScheme of ["light", "dark"]) {
  await popup.emulateMedia({ colorScheme });
  await popup.setViewportSize({ width: 360, height: 600 });
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  await popup.waitForTimeout(400);
  await popup.setViewportSize({ width: 360, height: await popup.evaluate(() => document.documentElement.scrollHeight) });
  await popup.screenshot({ path: `docs/settings-${colorScheme}.png` });
}
await context.close();

const label = (text) => `pad=iw:ih+54:0:54:color=0x0e0e10,drawtext=text='${text}':fontcolor=white:fontsize=26:x=(w-tw)/2:y=14`;
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "8", "-i", `${frames}/before-%03d.png`, "-framerate", "8", "-i", `${frames}/after-%03d.png`,
  "-filter_complex", `[0]${label("Without")}[a];[1]${label("With Calm Chat")},pad=iw+24:ih:24:0:color=0x0e0e10[b];[a][b]hstack,scale=800:-1:flags=lanczos,split[x][y];[x]palettegen=max_colors=96[p];[y][p]paletteuse=dither=none`,
  "docs/demo.gif"]);
