import { beforeEach, describe, expect, it } from "vitest";
import { ChatEngine, type EngineView, type Entry } from "../../src/engine";
import type { ChatMessage } from "../../src/message";

const chat = (value: string): ChatMessage => ({
  kind: "chat", author: "a", color: "", badges: [], context: "", parts: [{ type: "text", text: value }],
});

class FakeView implements EngineView {
  entries = new Map<number, Entry>();
  show(entry: Entry) { this.entries.set(entry.id, entry); }
  update() {}
  remove(id: number) { this.entries.delete(id); }
  clear() { this.entries.clear(); }
  get lines() {
    return [...this.entries.values()].map((e) => `${(e.message.parts[0] as { text: string }).text}${e.count > 1 ? ` x${e.count}` : ""}`);
  }
}

let view: FakeView;
beforeEach(() => { view = new FakeView(); });
const run = (engine: ChatEngine, from: number, to: number) => { for (let t = from; t <= to; t += 50) engine.tick(t); };

describe("pace", () => {
  it("never shows more than the chosen rate", () => {
    const engine = new ChatEngine(view, { rate: 2, fold: false });
    for (let i = 0; i < 10; i++) engine.push(i, chat(`m${i}`), 0);
    run(engine, 0, 2900);
    expect(view.lines).toEqual(["m0", "m1", "m2", "m3", "m4", "m5"]);
  });
  it("skips the oldest waiting messages instead of falling far behind", () => {
    const engine = new ChatEngine(view, { rate: 1, fold: false });
    for (let i = 0; i < 100; i++) engine.push(i, chat(`m${i}`), 0);
    expect(engine.waiting).toBe(8);
    expect(engine.skipped).toBe(92);
    engine.tick(0);
    expect(view.lines).toEqual(["m92"]);
  });
  it("shows priority messages first and never skips them", () => {
    const engine = new ChatEngine(view, { rate: 1, fold: true });
    engine.push(1, chat("before"), 0);
    engine.push(2, chat("for you"), 0, { priority: true });
    for (let i = 10; i < 100; i++) engine.push(i, chat(`m${i}`), 0);
    engine.tick(0);
    expect(view.lines).toEqual(["for you"]);
  });
  it("shows everything at once with no limit, and flushes when the limit is lifted", () => {
    const engine = new ChatEngine(view, { rate: 1, fold: false });
    engine.push(1, chat("a"), 0);
    engine.push(2, chat("b"), 0);
    engine.options = { rate: 0, fold: false };
    engine.push(3, chat("c"), 0);
    expect(view.lines).toEqual(["a", "b", "c"]);
  });
});

describe("folding", () => {
  it("counts repeats, both on screen and waiting", () => {
    const engine = new ChatEngine(view, { rate: 1, fold: true });
    engine.push(1, chat("LUL"), 0);
    engine.tick(0);
    engine.push(2, chat("lul lul"), 100);
    engine.push(3, chat("gg"), 100);
    engine.push(4, chat("GG"), 100);
    run(engine, 100, 1100);
    expect(view.lines).toEqual(["LUL x2", "gg x2"]);
  });
  it("starts a new row once the first has had time to scroll away", () => {
    const engine = new ChatEngine(view, { rate: 0, fold: true });
    engine.push(1, chat("gg"), 0);
    engine.push(2, chat("gg"), 20_000);
    engine.push(3, chat("gg"), 31_000);
    expect(view.lines).toEqual(["gg x2", "gg"]);
  });
  it("does not fold into a message that was skipped", () => {
    const engine = new ChatEngine(view, { rate: 1, fold: true });
    engine.push(1, chat("hello"), 0);
    for (let i = 10; i < 30; i++) engine.push(i, chat(`m${i}`), 0);
    engine.push(40, chat("hello"), 0);
    run(engine, 0, 20_000);
    expect(view.lines).toContain("hello");
  });
});

describe("moderation", () => {
  it("removes a deleted message, shown or waiting", () => {
    const engine = new ChatEngine(view, { rate: 1, fold: true });
    engine.push(1, chat("bad"), 0);
    engine.push(2, chat("worse"), 0);
    engine.push(3, chat("fine"), 0);
    engine.tick(0);
    engine.delete(1);
    engine.delete(2);
    run(engine, 100, 3000);
    expect(view.lines).toEqual(["fine"]);
  });
  it("lowers the count when one repeat is deleted", () => {
    const engine = new ChatEngine(view, { rate: 0, fold: true });
    engine.push(1, chat("gg"), 0);
    engine.push(2, chat("gg"), 0);
    engine.delete(2);
    expect(view.lines).toEqual(["gg"]);
  });
});
