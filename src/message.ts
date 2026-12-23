export type Part =
  | { type: "text"; text: string }
  | { type: "mention"; text: string }
  | { type: "link"; text: string; href: string }
  | { type: "emote"; name: string; src: string };

export interface Badge {
  label: string;
  src?: string;
  /** Kick draws its role badges as inline SVG with no label. */
  svg?: Element;
}

export interface ChatMessage {
  kind: "chat" | "notice";
  author: string;
  color: string;
  badges: Badge[];
  /** "Replying to ..." line, when the site shows one. */
  context: string;
  parts: Part[];
}

export function plainText(parts: Part[]): string {
  return parts.map((p) => (p.type === "emote" ? ` ${p.name} ` : p.text)).join("");
}

// People add invisible characters to get around "identical message" limits.
const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\u{e0000}-\u{e0fff}]/gu;

/**
 * Two messages with the same key say the same thing. "KEKW KEKW KEKW" matches
 * "KEKW", and "noooooo" matches "nooooooooo".
 */
export function foldKey(parts: Part[]): string {
  const words = plainText(parts)
    .replace(INVISIBLE, "")
    .toLowerCase()
    .replace(/(\p{L})\1{2,}/gu, "$1$1$1")
    .replace(/([!?.])\1+/g, "$1")
    .split(/\s+/)
    .filter(Boolean);
  return smallestRepeat(words).join(" ");
}

function smallestRepeat(words: string[]): string[] {
  for (let size = 1; size <= words.length / 2; size++) {
    if (words.length % size === 0 && words.every((word, i) => word === words[i % size])) {
      return words.slice(0, size);
    }
  }
  return words;
}

export interface CountedPart {
  part: Part;
  times: number;
}

/** Turns a run of the same emote into one emote and a count. */
export function groupEmotes(parts: Part[], group: boolean): CountedPart[] {
  const out: CountedPart[] = [];
  let gap: Part | undefined;
  for (const part of parts) {
    const last = out.at(-1);
    if (group && part.type === "emote" && last?.part.type === "emote" && last.part.name === part.name) {
      last.times++;
      gap = undefined;
      continue;
    }
    if (gap) out.push({ part: gap, times: 1 });
    gap = undefined;
    // Hold back a space after an emote until we know the run has ended.
    if (part.type === "text" && !part.text.replace(INVISIBLE, "").trim() && last?.part.type === "emote") gap = part;
    else out.push({ part, times: 1 });
  }
  return out;
}

export function matchesHighlight(message: ChatMessage, words: string[]): boolean {
  if (!words.length || message.kind !== "chat") return false;
  const text = plainText(message.parts).toLowerCase();
  return words.some((raw) => {
    const word = raw.trim().toLowerCase();
    if (!word) return false;
    for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
      if (!isWordChar(text[at - 1]) && !isWordChar(text[at + word.length])) return true;
    }
    return false;
  });
}

function isWordChar(char: string | undefined): boolean {
  return char !== undefined && /[\p{L}\p{N}_]/u.test(char);
}
