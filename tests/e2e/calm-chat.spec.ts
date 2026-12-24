import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

declare global {
  interface Window {
    add(user: string, body: string, options?: { color?: string; reply?: string }): HTMLElement;
    moderate(row: HTMLElement): void;
    clicked: string[];
  }
}

const rows = (page: Page) => page.locator("#calm-chat .row");
const say = (page: Page, user: string, body: string, options = {}) =>
  page.evaluate(([u, b, o]) => void window.add(u, b, o), [user, body, options] as const);

for (const site of ["twitch", "kick"] as const) {
  test.describe(site, () => {
    let page: Page;
    test.beforeEach(async ({ configure, twitch, kick }) => {
      page = site === "twitch" ? twitch : kick;
      await page.bringToFront();
      await configure({ rate: 0 });
      await expect(rows(page).filter({ hasText: "here before the extension" })).toBeVisible();
    });

    test("replaces the original list and switches back", async () => {
      const original = page.locator("[data-calm-chat-hidden]");
      await expect(original).toHaveCount(1);
      await expect(original).toBeHidden();
      await page.getByRole("button", { name: "Original chat" }).click();
      await expect(page.locator("#calm-chat")).toHaveCount(0);
      await expect(original).toHaveCount(0);
      await page.getByRole("button", { name: "Calm Chat" }).click();
      await expect(rows(page).first()).toBeVisible();
      await expect(page.locator("#calm-chat-return")).toHaveCount(0);
    });

    test("keeps receiving messages while the mouse is over it", async () => {
      await page.setViewportSize({ width: 380, height: 720 }); // Leaves room below the chat.
      await page.mouse.move(100, 700);
      await page.mouse.move(100, 300);
      await say(page, "sam", "still here");
      await expect(rows(page).last()).toContainText("sam: still here");
    });

    test("shows names, text, replies and links", async () => {
      await say(page, "sam", 'look <a href="https://example.com/x">example.com/x</a> :KEKW:', { reply: "alex" });
      const row = rows(page).last();
      await expect(row).toContainText("sam: look example.com/x");
      await expect(row.locator(".context")).toHaveText("Replying to @alex: earlier");
      await expect(row.getByRole("link")).toHaveAttribute("href", "https://example.com/x");
      await expect(row.getByRole("img", { name: "KEKW" })).toBeVisible();
      await expect(rows(page).filter({ hasText: "New messages" })).toHaveCount(0);
    });

    test("folds repeats and emote runs", async () => {
      await say(page, "a", ":KEKW: :KEKW: :KEKW:");
      await say(page, "b", ":KEKW:");
      await expect(rows(page).last()).toContainText("a:");
      await expect(rows(page).last().locator(".small")).toHaveText("×3");
      await expect(rows(page).last().locator(".count")).toHaveText("×2");
    });

    test("keeps emotes still until hovered", async () => {
      await say(page, "a", ":BLINK:");
      await expect(rows(page).last()).toContainText("a:");
      const emote = rows(page).last().locator(".emote");
      await expect.poll(() => emote.locator("canvas").evaluate((c: HTMLCanvasElement) => c.width)).toBe(32);
      const shots = [];
      for (let i = 0; i < 6; i++) shots.push((await emote.screenshot()).toString("base64"));
      expect(new Set(shots).size).toBe(1);
      // blink.gif starts red and turns blue, so this also proves it is the first frame.
      await expect(rows(page).last().locator(".badge img")).toHaveCount(0);
      const pixel = await page.evaluate(async (data) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
        context.drawImage(image, 0, 0);
        return [...context.getImageData(image.width / 2, image.height / 2, 1, 1).data.slice(0, 3)];
      }, shots[0]!);
      expect(pixel).toEqual([255, 0, 0]);
      await emote.hover();
      await expect(emote.locator("img")).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(emote.locator("canvas")).toBeVisible();
    });

    test("opens the site's own user card", async () => {
      await say(page, "sam", "hi");
      await rows(page).filter({ hasText: "sam: hi" }).locator(".name").click();
      expect(await page.evaluate(() => window.clicked)).toEqual(["sam"]);
    });

    test("keeps up with a long, busy chat in order", async () => {
      await page.evaluate(async () => {
        for (let i = 0; i < 400; i++) {
          window.add(`user${i}`, `message ${i}`);
          if (i % 4 === 0) await new Promise(requestAnimationFrame);
        }
      });
      await expect(rows(page).last()).toContainText("message 399");
      const numbers = (await rows(page).allTextContents()).map((t) => Number(/message (\d+)/.exec(t)?.[1]));
      expect(numbers).toEqual(Array.from({ length: 200 }, (_, i) => i + 200));
    });

    test("pauses when you scroll up and catches up on request", async () => {
      for (let i = 0; i < 40; i++) await say(page, "a", `line ${i}`);
      await expect(rows(page).last()).toContainText("line 39");
      await rows(page).last().hover();
      await page.mouse.wheel(0, -400);
      await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
      await say(page, "a", "while paused");
      await page.getByRole("button", { name: "1 new, jump to latest" }).click();
      await expect(rows(page).last()).toBeInViewport();
      await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    });
  });
}

test("removes messages a Kick moderator deletes", async ({ kick, configure }) => {
  await configure({ rate: 0 });
  await kick.evaluate(() => {
    const row = window.add("troll", "something awful");
    window.add("sam", "hello");
    setTimeout(() => window.moderate(row), 300);
  });
  await expect(rows(kick).last()).toContainText("hello");
  await expect(rows(kick).filter({ hasText: "awful" })).toHaveCount(0);
  await expect(rows(kick).filter({ hasText: "Deleted" })).toHaveCount(0);
});

test("removes messages Twitch takes out of the list", async ({ twitch, configure }) => {
  await configure({ rate: 0 });
  await twitch.evaluate(() => {
    const row = window.add("troll", "something awful");
    window.add("sam", "hello");
    setTimeout(() => row.remove(), 300);
  });
  await expect(rows(twitch).last()).toContainText("hello");
  await expect(rows(twitch).filter({ hasText: "awful" })).toHaveCount(0);
});

test("limits the pace and says what it skipped", async ({ twitch, configure }) => {
  await configure({ rate: 1, highlights: ["sam"] });
  await expect(rows(twitch).first()).toBeVisible();
  await twitch.waitForTimeout(300); // let the new settings arrive
  await twitch.evaluate(() => {
    for (let i = 0; i < 60; i++) window.add("a", `flood ${i}`);
    window.add("b", "hey sam!");
  });
  await expect(rows(twitch).filter({ hasText: "hey sam!" })).toHaveClass(/highlight/, { timeout: 2500 });
  expect(await rows(twitch).filter({ hasText: "flood" }).count()).toBeLessThan(5);
  await expect(twitch.locator("#calm-chat .status")).toContainText("skipped to keep pace");
});

test("loads its fonts and announces only when asked", async ({ twitch, configure }) => {
  const log = twitch.getByRole("log", { name: "Calm Chat messages" });
  await expect(log).toHaveAttribute("aria-live", "off");
  await expect.poll(() => twitch.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, "")))).toContain("Calm Atkinson");
  await configure({ announce: true, font: "opendyslexic" });
  await expect(log).toHaveAttribute("aria-live", "polite");
  await expect.poll(() => twitch.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, "")))).toContain("Calm OpenDyslexic");
});

test("moves through messages with the arrow keys", async ({ twitch, configure }) => {
  await configure({ rate: 0 });
  for (const n of [1, 2, 3]) await say(twitch, "a", `line ${n}`);
  await expect(rows(twitch).last()).toContainText("line 3");
  await twitch.getByRole("log", { name: "Calm Chat messages" }).focus();
  await twitch.keyboard.press("ArrowUp");
  await twitch.keyboard.press("ArrowUp");
  await expect(rows(twitch).filter({ hasText: "line 2" })).toBeFocused();
  await expect(twitch.getByRole("button", { name: "Resume" })).toBeVisible();
});

test("saves settings from the popup", async ({ context, twitch, configure }) => {
  await configure({});
  const id = new URL(context.serviceWorkers()[0]!.url()).host;
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.getByRole("radio", { name: "Contrast" }).check();
  await popup.getByLabel("Text size").fill("24");
  await popup.getByLabel("Highlight words").fill("sam, giveaway");
  await popup.getByLabel("Highlight words").blur();
  await expect(twitch.locator("#calm-chat")).toHaveAttribute("data-theme", "contrast");
  await expect(twitch.locator("#calm-chat")).toHaveCSS("font-size", "24px");
  await expect(popup.locator("#preview .row").first()).toHaveCSS("font-size", "24px");
  await expect(popup.getByRole("link", { name: "creyz3e" })).toHaveAttribute("href", "https://github.com/creyz3e");
  await popup.reload();
  await expect(popup.getByLabel("Highlight words")).toHaveValue("sam, giveaway");
});
