import { foldKey, type ChatMessage } from "./message";

/** After this long the same message gets a new row, because the first one has scrolled away. */
const FOLD_WINDOW_MS = 30_000;
/** The furthest chat may fall behind live before older messages are skipped. */
const MAX_DELAY_S = 8;

export interface Entry {
  id: number;
  message: ChatMessage;
  key: string;
  count: number;
  firstSeen: number;
  priority: boolean;
  shown: boolean;
  shownAt: Date;
}

export interface EngineView {
  show(entry: Entry): void;
  update(entry: Entry): void;
  remove(id: number): void;
  clear(): void;
}

export interface EngineOptions {
  rate: number;
  fold: boolean;
}

/** Decides which messages appear, when, and which fold together. No DOM in here. */
export class ChatEngine {
  skipped = 0;
  private queue: Entry[] = [];
  private byKey = new Map<string, Entry>();
  /** Every live message id, including the ones folded into another entry. */
  private byId = new Map<number, Entry>();
  private lastShown = -Infinity;

  constructor(
    private view: EngineView,
    public options: EngineOptions,
  ) {}

  get waiting(): number {
    return this.queue.length;
  }

  push(id: number, message: ChatMessage, now: number, { priority = false, immediate = false } = {}): void {
    const key = message.kind === "chat" ? foldKey(message.parts) : "";
    if (this.options.fold && key && !priority) {
      const twin = this.byKey.get(key);
      if (twin && now - twin.firstSeen <= FOLD_WINDOW_MS) {
        twin.count++;
        this.byId.set(id, twin);
        if (twin.shown) this.view.update(twin);
        return;
      }
    }

    const entry: Entry = { id, message, key, count: 1, firstSeen: now, priority, shown: false, shownAt: new Date() };
    this.byId.set(id, entry);
    if (key && !priority) this.byKey.set(key, entry);

    if (immediate || this.options.rate === 0) {
      this.flush();
      this.display(entry, now);
      return;
    }
    if (priority) {
      const firstNormal = this.queue.findIndex((e) => !e.priority);
      this.queue.splice(firstNormal === -1 ? this.queue.length : firstNormal, 0, entry);
    } else {
      this.queue.push(entry);
    }
    this.dropOverflow();
  }

  /** Call often. Shows whatever is due. */
  tick(now: number): void {
    if (this.options.rate === 0) {
      this.flush(now);
      return;
    }
    const gap = 1000 / this.options.rate;
    if (now - this.lastShown < gap) return;
    const next = this.queue.shift();
    // Advance by exactly one gap when busy, so timer jitter does not lower the rate.
    if (next) this.display(next, now - this.lastShown < gap * 2 ? this.lastShown + gap : now);
    if (this.byId.size > 4000) this.forgetOld(now);
  }

  /** The site edited a message, for example when another extension adds its emotes. */
  edit(id: number, message: ChatMessage): void {
    const entry = this.byId.get(id);
    if (!entry || entry.id !== id) return;
    entry.message = message;
    if (entry.shown) this.view.update(entry);
  }

  /** The message was deleted by a moderator. */
  delete(id: number): void {
    const entry = this.byId.get(id);
    if (!entry) return;
    this.byId.delete(id);
    if (entry.id !== id) {
      entry.count--;
      if (entry.shown) this.view.update(entry);
      return;
    }
    this.forget(entry);
    if (entry.shown) this.view.remove(entry.id);
    else this.queue = this.queue.filter((e) => e !== entry);
  }

  clear(): void {
    this.queue = [];
    this.byKey.clear();
    this.byId.clear();
    this.skipped = 0;
    this.lastShown = -Infinity;
    this.view.clear();
  }

  private flush(now = this.lastShown): void {
    for (const entry of this.queue.splice(0)) this.display(entry, now);
  }

  private display(entry: Entry, at: number): void {
    entry.shown = true;
    entry.shownAt = new Date();
    this.lastShown = at;
    this.view.show(entry);
  }

  private dropOverflow(): void {
    const limit = Math.max(3, Math.ceil(this.options.rate * MAX_DELAY_S));
    while (this.queue.length > limit) {
      const oldest = this.queue.findIndex((e) => !e.priority);
      if (oldest === -1) return;
      const [entry] = this.queue.splice(oldest, 1);
      this.skipped += entry!.count;
      this.forget(entry!);
    }
  }

  private forget(entry: Entry): void {
    if (this.byKey.get(entry.key) === entry) this.byKey.delete(entry.key);
    for (const [id, e] of this.byId) if (e === entry) this.byId.delete(id);
  }

  private forgetOld(now: number): void {
    for (const [id, entry] of this.byId) {
      if (this.byId.size <= 2000) break;
      if (entry.shown) this.byId.delete(id);
    }
    for (const [key, entry] of this.byKey) if (now - entry.firstSeen > FOLD_WINDOW_MS) this.byKey.delete(key);
  }
}
