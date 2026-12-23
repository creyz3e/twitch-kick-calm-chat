import type { Badge, ChatMessage, Part } from "./message";

export interface Site {
  name: string;
  /** The element whose children are chat rows. */
  findList(): HTMLElement | null;
  /** What to hide while Calm Chat is on. */
  original(list: HTMLElement): HTMLElement;
  /** Where to place Calm Chat. It must be positioned. */
  container(list: HTMLElement): HTMLElement;
  scroller(list: HTMLElement): HTMLElement;
  /** Null for rows that are not messages. "deleted" once a moderator removed it. */
  read(row: HTMLElement): ChatMessage | "deleted" | null;
  /** The element that opens the site's own user card. */
  nameButton(row: HTMLElement): HTMLElement | null;
  isLight(): boolean;
}

const twitch: Site = {
  name: "twitch",
  findList: () =>
    document.querySelector<HTMLElement>(".seventv-chat-list") ??
    document.querySelector<HTMLElement>(".chat-scrollable-area__message-container"),
  container: (list) =>
    list.closest<HTMLElement>('[class*="chat-list--"]') ?? twitch.original(list).parentElement!,
  original(list) {
    // Hide the child of the container that holds the list, whoever drew it.
    const container = list.closest<HTMLElement>('[class*="chat-list--"]');
    let el = list;
    while (el.parentElement && el.parentElement !== container && !(!container && el.matches(".scrollable-area"))) {
      el = el.parentElement;
    }
    return el;
  },
  scroller: (list) => list.closest<HTMLElement>(".scrollable-area, .seventv-message-container") ?? list,
  read(row) {
    const seventv = row.querySelector<HTMLElement>(".seventv-user-message");
    if (seventv) return readSevenTv(seventv);
    const line = row.querySelector<HTMLElement>(".chat-line__message");
    if (!line) return notice(row);
    const body = line.querySelector<HTMLElement>('[data-a-target="chat-line-message-body"]');
    if (!body || line.querySelector('[class*="message--deleted"]')) return "deleted";
    const name = line.querySelector<HTMLElement>(".chat-author__display-name");
    return {
      kind: "chat",
      author: text(name),
      color: name?.style.color ?? "",
      badges: imageBadges(line.querySelectorAll<HTMLImageElement>("img.chat-badge")),
      context: replyLine(line, body),
      parts: readParts(body),
    };
  },
  nameButton: (row) => row.querySelector<HTMLElement>(".chat-line__username, .seventv-chat-user-username"),
  isLight: () => document.documentElement.classList.contains("tw-root--theme-light"),
};

function readSevenTv(line: HTMLElement): ChatMessage | "deleted" {
  const body = line.querySelector<HTMLElement>(".seventv-chat-message-body");
  if (!body || line.classList.contains("deleted")) return "deleted";
  return {
    kind: "chat",
    author: text(line.querySelector(".seventv-chat-user-username")),
    color: line.querySelector<HTMLElement>(".seventv-chat-user")?.style.color ?? "",
    badges: imageBadges(line.querySelectorAll<HTMLImageElement>(".seventv-chat-user-badge-list img")),
    context: "",
    parts: readParts(body),
  };
}

const kick: Site = {
  name: "kick",
  findList: () => document.querySelector<HTMLElement>("#chatroom-messages > div"),
  original: (list) => list.parentElement!,
  container: (list) => list.parentElement!.parentElement!,
  scroller: (list) => list.parentElement!,
  read(row) {
    if (!row.hasAttribute("data-index")) return null;
    const name = [...row.querySelectorAll<HTMLElement>("button[data-prevent-expand][title]")].at(-1);
    // The "New messages" divider is drawn with one-pixel lines.
    if (!name) return row.querySelector(".h-px") ? null : notice(row);
    // 7TV hides Kick's own text and puts its version next to it.
    const body =
      [...row.querySelectorAll<HTMLElement>(".seventv-text-token")].at(-1) ??
      [...row.querySelectorAll<HTMLElement>("span.font-normal")].at(-1);
    // Kick swaps the text of a removed message for "Deleted by a moderator".
    if (!body) return "deleted";
    const badgeBox = name.previousElementSibling;
    return {
      kind: "chat",
      author: text(name),
      color: name.style.color,
      badges: badgeBox ? [...badgeBox.querySelectorAll("img, svg")].map(kickBadge) : [],
      context: replyLine(row, name),
      parts: readParts(body),
    };
  },
  nameButton: (row) => [...row.querySelectorAll<HTMLElement>("button[data-prevent-expand][title]")].at(-1) ?? null,
  isLight: () => false,
};

function kickBadge(el: Element): Badge {
  return el instanceof HTMLImageElement ? { label: el.alt, src: imageSource(el) } : { label: "", svg: el };
}

function imageBadges(images: Iterable<HTMLImageElement>): Badge[] {
  return [...images].map((img) => ({ label: img.alt, src: imageSource(img) }));
}

/** Finds the short "Replying to ..." line that sites draw above a message. */
function replyLine(row: HTMLElement, before: Element): string {
  for (const el of row.querySelectorAll<HTMLElement>("p, span, div")) {
    if (!(el.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING) || el.contains(before)) continue;
    const line = text(el);
    if (/^replying to /i.test(line)) return line;
  }
  return "";
}

function notice(row: HTMLElement): ChatMessage | null {
  const line = text(row);
  if (!line) return null;
  return { kind: "notice", author: "", color: "", badges: [], context: "", parts: [{ type: "text", text: line }] };
}

function text(el: Element | null | undefined): string {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function readParts(body: HTMLElement): Part[] {
  const parts: Part[] = [];
  const addText = (value: string) => {
    const last = parts.at(-1);
    if (last?.type === "text") last.text += value;
    else if (value) parts.push({ type: "text", text: value });
  };
  const walk = (node: Node) => {
    if (node instanceof Text) return addText(node.data);
    if (!(node instanceof HTMLElement) || node.style.display === "none") return;
    if (node instanceof HTMLImageElement) {
      const src = imageSource(node);
      const name = node.alt.trim();
      if (src && name) parts.push({ type: "emote", name, src });
      else addText(name);
      return;
    }
    if (node instanceof HTMLAnchorElement && /^https?:$/.test(node.protocol)) {
      parts.push({ type: "link", text: text(node) || node.href, href: node.href });
      return;
    }
    if (node.matches(".mention-fragment, .mention-token")) {
      parts.push({ type: "mention", text: text(node) });
      return;
    }
    node.childNodes.forEach(walk);
  };
  walk(body);
  return parts;
}

/** Picks the sharpest image up to 2x. Returns "" for anything that is not https. */
export function imageSource(img: HTMLImageElement): string {
  let best = img.getAttribute("src") ?? "";
  let density = best ? 1 : 0;
  for (const candidate of (img.getAttribute("srcset") ?? "").split(/,\s+|,(?=https?:|\/\/)/)) {
    const [url, size = "1x"] = candidate.trim().split(/\s+/);
    const value = parseFloat(size);
    if (url && (!best || (value > density && value <= 2))) [best, density] = [url, value];
  }
  if (!best) return "";
  try {
    const url = new URL(best, location.href);
    url.hash = ""; // Twitch numbers each use of an emote here, which would defeat caching.
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export function currentSite(host = location.hostname): Site | null {
  if (host === "twitch.tv" || host.endsWith(".twitch.tv")) return twitch;
  if (host === "kick.com" || host.endsWith(".kick.com")) return kick;
  return null;
}

/** The channel being watched, from the address. Used to spot the streamer's own messages. */
export function channelName(path = location.pathname): string {
  const [first = "", second = ""] = path.split("/").filter(Boolean);
  const wrapped = ["popout", "embed", "moderator"].includes(first);
  return (wrapped ? second : first).toLowerCase();
}
