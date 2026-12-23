import { test as base, chromium, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const page = (name: string) => readFileSync(path.resolve(`tests/e2e/pages/${name}.html`), "utf8");

// Similar to what the real sites send, so blocked fonts or styles show up here.
const CSP = "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https:; font-src 'self'";

export const test = base.extend<{ context: BrowserContext; configure: (change: object) => Promise<void>; twitch: Page; kick: Page }>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      viewport: { width: 380, height: 640 },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
    });
    await context.route(/^https:/, (route) => {
      const { hostname, pathname } = new URL(route.request().url());
      if (pathname.endsWith(".gif")) {
        return route.fulfill({ path: path.resolve(`tests/e2e/pages${pathname}`), contentType: "image/gif" });
      }
      const name = hostname === "kick.com" ? "kick" : hostname === "www.twitch.tv" ? "twitch" : null;
      if (!name) return route.abort();
      return route.fulfill({ body: page(name), contentType: "text/html", headers: { "content-security-policy": CSP } });
    });
    await use(context);
    await context.close();
  },
  configure: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use((change) => worker.evaluate((c) => chrome.storage.sync.set(c), change));
  },
  twitch: async ({ context }, use) => {
    const tab = await context.newPage();
    await tab.goto("https://www.twitch.tv/somestreamer");
    await use(tab);
  },
  kick: async ({ context }, use) => {
    const tab = await context.newPage();
    await tab.goto("https://kick.com/somestreamer");
    await use(tab);
  },
});
export { expect } from "@playwright/test";
