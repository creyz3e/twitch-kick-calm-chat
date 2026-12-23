import type { ChatMessage } from "./message";
import type { Site } from "./sites";

export interface FeedListener {
  add(id: number, message: ChatMessage, row: HTMLElement, backlog: boolean): void;
  edit(id: number, message: ChatMessage): void;
  delete(id: number): void;
}

/** Watches the site's own chat list and reports what happens in it. */
export class ChatFeed {
  private ids = new WeakMap<Node, number>();
  private current = new Set<HTMLElement>();
  private seen = new WeakMap<Node, string>();
  private observer = new MutationObserver((records) => this.onChange(records));
  private static nextId = 1;

  constructor(
    private site: Site,
    readonly list: HTMLElement,
    private listener: FeedListener,
  ) {}

  start(): void {
    this.observer.observe(this.list, { childList: true, subtree: true, characterData: true });
    for (const row of this.rows()) this.addRow(row, true);
  }

  stop(): void {
    this.observer.disconnect();
  }

  private rows(): HTMLElement[] {
    const rows = [...this.list.children].filter((el): el is HTMLElement => el instanceof HTMLElement);
    // Kick positions rows by index, so their order in the page is not guaranteed.
    return rows.every((r) => r.dataset.index)
      ? rows.sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index))
      : rows;
  }

  private onChange(records: MutationRecord[]): void {
    const edited = new Set<HTMLElement>();
    let moved = false;
    for (const record of records) {
      if (record.target === this.list) moved = true;
      else {
        const row = this.rowOf(record.target);
        if (row) edited.add(row);
      }
    }
    if (moved) this.syncRows();
    for (const row of edited) this.editRow(row);
    this.keepAtBottom();
  }

  private syncRows(): void {
    const rows = this.rows();
    const present = new Set(rows);
    const gone = [...this.current].filter((row) => !present.has(row));
    for (const row of gone) this.current.delete(row);

    // Sites drop the oldest rows as chat grows. A row that goes missing while an
    // older one is still there was taken out by a moderator.
    const oldest = Math.min(...[...this.current].map((row) => this.ids.get(row)!));
    for (const row of gone) {
      const id = this.ids.get(row)!;
      if (id > oldest) this.listener.delete(id);
    }

    // Only rows below the last known one are new. Anything above it is an old
    // row that a virtual list has drawn again.
    let lastKnown = -1;
    rows.forEach((row, i) => {
      if (this.current.has(row)) lastKnown = i;
    });
    for (const row of rows.slice(lastKnown + 1)) this.addRow(row, false);
  }

  private addRow(row: HTMLElement, backlog: boolean): void {
    if (this.ids.has(row)) return;
    const message = this.site.read(row);
    if (!message || message === "deleted") return;
    const id = ChatFeed.nextId++;
    this.ids.set(row, id);
    this.current.add(row);
    this.seen.set(row, signature(message));
    this.listener.add(id, message, row, backlog);
  }

  private editRow(row: HTMLElement): void {
    const id = this.ids.get(row);
    if (id === undefined) {
      // Some rows are filled in just after they are added.
      if (row === this.rows().at(-1)) this.addRow(row, false);
      return;
    }
    const message = this.site.read(row);
    if (message === "deleted") return this.listener.delete(id);
    if (!message) return;
    const next = signature(message);
    if (this.seen.get(row) === next) return;
    this.seen.set(row, next);
    this.listener.edit(id, message);
  }

  private rowOf(node: Node): HTMLElement | null {
    let el: Node | null = node;
    while (el && el.parentNode !== this.list) el = el.parentNode;
    return el instanceof HTMLElement ? el : null;
  }

  /** The hidden list must stay at the bottom or the site stops adding messages to it. */
  private keepAtBottom(): void {
    const scroller = this.site.scroller(this.list);
    if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > scroller.clientHeight) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }
}

function signature(message: ChatMessage): string {
  return JSON.stringify([message.author, message.color, message.context, message.parts, message.badges.map((b) => b.src ?? "svg")]);
}
