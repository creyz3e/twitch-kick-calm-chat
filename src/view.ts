import { readableColor, type Rgb } from "./color";
import { renderEmote, still } from "./emotes";
import type { Entry, EngineView } from "./engine";
import { groupEmotes, type Badge, type ChatMessage, type Part } from "./message";
import type { Settings } from "./settings";
import css from "./view.css";

const BACKGROUNDS: Record<"dark" | "light" | "contrast", Rgb> = {
  dark: [24, 24, 27],
  light: [255, 255, 255],
  contrast: [0, 0, 0],
};
const MAX_ROWS = 200;
const MAX_ROWS_PAUSED = 1000;

export interface ViewActions {
  openUser(id: number): void;
  showOriginal(): void;
}

/** The chat you see. It lives in a shadow root, so site styles cannot reach it. */
export class ChatView implements EngineView {
  readonly host = document.createElement("div");
  private log = document.createElement("div");
  private status = document.createElement("span");
  private pauseButton = button("Pause", () => this.setPaused(!this.paused));
  private jump = button("", () => this.setPaused(false));
  private rows = new Map<number, HTMLElement>();
  private entries = new WeakMap<HTMLElement, Entry>();
  private filled = new WeakMap<HTMLElement, ChatMessage>();
  private paused = false;
  private missed = 0;
  private highlighted: (entry: Entry) => boolean = () => false;

  constructor(
    private settings: Settings,
    private light: boolean,
    private actions: ViewActions,
  ) {
    this.host.id = "calm-chat";
    const root = this.host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];

    this.log.className = "log";
    this.log.tabIndex = 0;
    this.log.setAttribute("role", "log");
    this.log.setAttribute("aria-label", "Calm Chat messages");
    this.log.setAttribute("aria-relevant", "additions");
    this.log.addEventListener("scroll", () => this.onScroll());
    this.log.addEventListener(
      "wheel",
      (e) => {
        // Pause on the first notch, before the next message can pull the list back down.
        if (e.deltaY < 0 && !this.paused && this.log.scrollTop > 0) this.setPaused(true);
      },
      { passive: true },
    );
    this.log.addEventListener("keydown", (e) => this.onKey(e));

    this.jump.className = "jump";
    this.jump.hidden = true;
    this.status.className = "status";

    const bar = document.createElement("div");
    bar.className = "bar";
    const original = button("Original chat", () => this.actions.showOriginal());
    original.className = "quiet";
    original.title = "Switch back to the site's own chat (Alt+Shift+C)";
    bar.append(this.status, this.pauseButton, original);
    root.append(this.log, this.jump, bar);
    this.apply(settings, light, this.highlighted);
  }

  apply(settings: Settings, light: boolean, highlighted: (entry: Entry) => boolean): void {
    this.settings = settings;
    this.light = light;
    this.highlighted = highlighted;
    this.host.dataset.theme = this.theme;
    this.host.dataset.font = settings.font;
    this.host.style.setProperty("--size", `${settings.fontSize}px`);
    this.host.style.setProperty("--gap", `${settings.spacing}px`);
    this.updateLive();
    for (const row of this.rows.values()) this.fill(row, this.entries.get(row)!);
    this.follow();
  }

  show(entry: Entry): void {
    const row = document.createElement("div");
    row.className = "row";
    row.tabIndex = -1;
    this.entries.set(row, entry);
    this.fill(row, entry);
    this.rows.set(entry.id, row);
    this.log.append(row);

    const limit = this.paused ? MAX_ROWS_PAUSED : MAX_ROWS;
    for (const [id, old] of this.rows) {
      if (this.rows.size <= limit) break;
      this.rows.delete(id);
      old.remove();
    }
    if (this.paused) {
      this.missed++;
      this.updateJump();
    }
    this.follow();
  }

  update(entry: Entry): void {
    const row = this.rows.get(entry.id);
    if (!row) return;
    // Rebuilding the row would make a screen reader read it again.
    if (this.filled.get(row) === entry.message) this.fillCount(row, entry);
    else this.fill(row, entry);
    this.follow();
  }

  remove(id: number): void {
    this.rows.get(id)?.remove();
    this.rows.delete(id);
  }

  clear(): void {
    this.rows.clear();
    this.log.replaceChildren();
    this.setPaused(false);
  }

  setStatus(waiting: number, skipped: number): void {
    const parts = [];
    if (waiting > 1) parts.push(`${waiting} waiting`);
    if (skipped) parts.push(`${skipped.toLocaleString()} skipped to keep pace`);
    const text = parts.join(", ");
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  private get theme(): "dark" | "light" | "contrast" {
    if (this.settings.theme === "auto") return this.light ? "light" : "dark";
    return this.settings.theme;
  }

  private fill(row: HTMLElement, entry: Entry): void {
    const { message } = entry;
    row.replaceChildren();
    row.classList.toggle("notice", message.kind === "notice");
    row.classList.toggle("highlight", this.highlighted(entry));

    if (message.context) {
      const context = document.createElement("div");
      context.className = "context";
      context.textContent = message.context;
      row.append(context);
    }
    if (this.settings.timestamps) {
      const time = document.createElement("span");
      time.className = "time";
      time.setAttribute("aria-hidden", "true");
      time.textContent = clock(entry.shownAt);
      row.append(time, " ");
    }
    if (message.kind === "chat") {
      if (this.settings.badges) {
        const animated = this.settings.emotes === "animated";
        row.append(...message.badges.map((badge) => renderBadge(badge, animated)));
      }
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = message.author;
      name.style.color = this.theme === "contrast" ? "" : readableColor(message.color, BACKGROUNDS[this.theme]);
      name.addEventListener("click", () => this.actions.openUser(entry.id));
      row.append(name, ": ");
    }
    for (const { part, times } of groupEmotes(message.parts, this.settings.fold)) {
      row.append(this.renderPart(part));
      if (times > 1) row.append(counter(times, "small"));
    }
    this.filled.set(row, message);
    this.fillCount(row, entry);
  }

  private fillCount(row: HTMLElement, entry: Entry): void {
    row.querySelector(".count")?.remove();
    row.ariaDescription = entry.count > 1 ? `Sent ${entry.count} times` : null;
    if (entry.count < 2) return;
    const count = counter(entry.count, "count");
    // The description above says this on focus, without interrupting a reader each time it changes.
    count.setAttribute("aria-hidden", "true");
    row.append(count);
  }

  private renderPart(part: Part): Node {
    if (part.type === "emote") return renderEmote(part.name, part.src, this.settings.emotes);
    if (part.type === "text") return document.createTextNode(part.text);
    if (part.type === "mention") {
      const mention = document.createElement("strong");
      mention.textContent = part.text;
      return mention;
    }
    const link = document.createElement("a");
    link.href = part.href;
    link.textContent = part.text;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    this.missed = 0;
    this.pauseButton.textContent = paused ? "Resume" : "Pause";
    this.pauseButton.classList.toggle("on", paused);
    this.updateJump();
    this.updateLive();
    this.follow();
  }

  private updateJump(): void {
    this.jump.hidden = !this.paused;
    this.jump.textContent = this.missed ? `${this.missed} new, jump to latest` : "Paused, jump to latest";
  }

  private updateLive(): void {
    this.log.setAttribute("aria-live", this.settings.announce && !this.paused ? "polite" : "off");
  }

  private follow(): void {
    if (!this.paused) this.log.scrollTop = this.log.scrollHeight;
  }

  private lastTop = 0;
  private onScroll(): void {
    const { scrollTop, scrollHeight, clientHeight } = this.log;
    const fromBottom = scrollHeight - scrollTop - clientHeight;
    // Only a scroll upwards pauses. Growing content alone never should.
    if (!this.paused && scrollTop < this.lastTop && fromBottom > 5) this.setPaused(true);
    else if (this.paused && scrollTop > this.lastTop && fromBottom < 5) this.setPaused(false);
    this.lastTop = scrollTop;
  }

  private onKey(event: KeyboardEvent): void {
    const rows = [...this.rows.values()];
    if (!rows.length) return;
    const root = this.host.shadowRoot!;
    const at = rows.indexOf(root.activeElement as HTMLElement);
    let next: number;
    if (event.key === "ArrowUp") next = at === -1 ? rows.length - 1 : Math.max(0, at - 1);
    else if (event.key === "ArrowDown") next = at === -1 ? rows.length - 1 : Math.min(rows.length - 1, at + 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = rows.length - 1;
    else if (event.key === "Enter" && at !== -1) {
      this.actions.openUser(this.entries.get(rows[at]!)!.id);
      return;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    if (!this.paused && next < rows.length - 1) this.setPaused(true);
    rows[next]!.focus();
  }
}

/** Shown in the corner of the original chat, so there is always a way back. */
export function createReturnButton(onClick: () => void): HTMLElement {
  const host = document.createElement("div");
  host.id = "calm-chat-return";
  const root = host.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { position: absolute; right: 14px; bottom: 8px; z-index: 5; }
    /* Kick shows its "new messages" button at the bottom. */
    :host([data-site="kick"]) { top: 8px; bottom: auto; }
    button { font: 12px Arial, sans-serif; color: #efeff1; background: #18181b; border: 1px solid #6e6e78;
      border-radius: 4px; padding: 3px 8px; cursor: pointer; }
    button:hover { border-color: #efeff1; }
    button:focus-visible { outline: 2px solid #9ad1ff; }
  `);
  root.adoptedStyleSheets = [sheet];
  root.append(button("Calm Chat", onClick));
  return host;
}

function renderBadge(badge: Badge, animated: boolean): Node {
  const box = document.createElement("span");
  box.className = "badge";
  box.setAttribute("aria-hidden", "true");
  if (badge.src) {
    box.title = badge.label;
    // Badges can move too, so they get the same treatment as emotes.
    if (animated) {
      const img = document.createElement("img");
      img.src = badge.src;
      img.alt = "";
      box.append(img);
    } else box.append(still(badge.src, () => box.remove()));
  } else if (badge.svg) {
    box.append(badge.svg.cloneNode(true));
  }
  return box;
}

function counter(times: number, className: string): HTMLElement {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = `×${times}`;
  return el;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  el.addEventListener("click", onClick);
  return el;
}

function clock(at: Date): string {
  return at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
