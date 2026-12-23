import { ChatEngine } from "./engine";
import { matchesHighlight, type ChatMessage, type Part } from "./message";
import type { Settings } from "./settings";
import { ChatView } from "./view";

const star: Part = { type: "emote", name: "Star", src: "icons/star.gif" };
const badge = { label: "Sample badge", src: "icons/32.png" };

const chat = (author: string, color: string, parts: Part[]): ChatMessage => ({
  kind: "chat",
  author,
  color,
  badges: [badge],
  context: "",
  parts,
});
const text = (value: string): Part => ({ type: "text", text: value });

const SAMPLE = [
  chat("mossy_otter", "#6495ed", [star, star, star]),
  chat("nightbus", "#ff7f50", [text("LETS GOOOO")]),
  chat("tofu_knight", "#b482ff", [text("lets gooooooo")]),
  chat("pixelfern", "#3cb371", [text("that jump was so clean")]),
];

/** A sample chat in the popup, drawn by the same code as the real one. */
export class Preview {
  private view: ChatView;
  private engine: ChatEngine;

  constructor(parent: HTMLElement, settings: Settings) {
    this.view = new ChatView(settings, false, { openUser() {}, showOriginal() {} });
    this.view.host.dataset.preview = "";
    // It is described by its container, and nothing in it is worth a tab stop.
    this.view.host.inert = true;
    this.engine = new ChatEngine(this.view, { rate: 0, fold: settings.fold });
    parent.append(this.view.host);
    this.apply(settings);
  }

  apply(settings: Settings): void {
    this.engine.options = { rate: 0, fold: settings.fold };
    this.engine.clear();
    this.view.apply(settings, false, (entry) => matchesHighlight(entry.message, settings.highlights));
    SAMPLE.forEach((message, i) => this.engine.push(i, message, 0));
  }
}
