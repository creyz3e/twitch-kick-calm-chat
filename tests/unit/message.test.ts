import { describe, expect, it } from "vitest";
import { foldKey, groupEmotes, matchesHighlight, type ChatMessage, type Part } from "../../src/message";

const text = (value: string): Part[] => [{ type: "text", text: value }];
const emote = (name: string): Part => ({ type: "emote", name, src: "https://example.com/e.gif" });
const chat = (value: string): ChatMessage => ({ kind: "chat", author: "a", color: "", badges: [], context: "", parts: text(value) });

describe("foldKey", () => {
  it("ignores case, spacing, stretched letters and invisible padding", () => {
    expect(foldKey(text("Nooooooo  WAY!!! \u034f\u{e0000}"))).toBe(foldKey(text("noooo way!")));
  });
  it("treats a repeated emote like a single one, whether typed or drawn", () => {
    expect(foldKey(text("KEKW KEKW KEKW"))).toBe("kekw");
    expect(foldKey([emote("KEKW"), emote("KEKW")])).toBe("kekw");
  });
  it("keeps different messages apart", () => {
    expect(foldKey(text("1 2 1 3"))).not.toBe(foldKey(text("1 2")));
    expect(foldKey(text("good"))).not.toBe(foldKey(text("god")));
  });
  it("does not split a non-Latin message or lose emoji", () => {
    expect(foldKey(text("مرحبا 👋"))).toBe("مرحبا 👋");
  });
});

describe("groupEmotes", () => {
  it("counts a run and keeps the text around it", () => {
    const out = groupEmotes([...text("so "), emote("A"), ...text(" "), emote("A"), ...text(" good "), emote("A")], true);
    expect(out.map((o) => [o.part.type === "emote" ? o.part.name : (o.part as { text: string }).text, o.times])).toEqual([
      ["so ", 1], ["A", 2], [" good ", 1], ["A", 1],
    ]);
  });
  it("keeps the space between different emotes", () => {
    expect(groupEmotes([emote("A"), ...text(" "), emote("B")], true)).toHaveLength(3);
  });
  it("leaves emotes alone when folding is off", () => {
    expect(groupEmotes([emote("A"), emote("A")], false)).toHaveLength(2);
  });
});

describe("matchesHighlight", () => {
  it("matches whole words only", () => {
    expect(matchesHighlight(chat("hey Sam, hi"), ["sam"])).toBe(true);
    expect(matchesHighlight(chat("same here, @sam"), ["sam"])).toBe(true);
    expect(matchesHighlight(chat("same here"), ["sam"])).toBe(false);
    expect(matchesHighlight(chat("anything"), ["", " "])).toBe(false);
  });
});
