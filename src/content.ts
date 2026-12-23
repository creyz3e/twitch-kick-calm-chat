import { ChatEngine } from "./engine";
import { ChatFeed } from "./feed";
import { matchesHighlight, type ChatMessage } from "./message";
import { loadFont } from "./fonts";
import { loadSettings, onSettingsChange, saveSettings, type Settings } from "./settings";
import { channelName, currentSite, type Site } from "./sites";
import { ChatView, createReturnButton } from "./view";

const HIDDEN = "data-calm-chat-hidden";

class CalmChat {
  private feed: ChatFeed | null = null;
  private view: ChatView;
  private engine: ChatEngine;
  private hidden: HTMLElement | null = null;
  private rows = new Map<number, WeakRef<HTMLElement>>();
  private channel = channelName();
  private returnButton = createReturnButton(() => void saveSettings({ enabled: true }));

  constructor(
    private site: Site,
    private settings: Settings,
  ) {
    this.view = new ChatView(settings, site.isLight(), {
      openUser: (id) => this.openUser(id),
      showOriginal: () => void saveSettings({ enabled: false }),
    });
    this.view.host.dataset.site = site.name;
    this.returnButton.dataset.site = site.name;
    this.view.host.addEventListener("mouseenter", () => this.endHover());
    this.engine = new ChatEngine(this.view, settings);
    this.apply(settings);
    setInterval(() => this.tick(), 50);
    setInterval(() => this.check(), 1000);
    this.check();
  }

  apply(settings: Settings): void {
    this.settings = settings;
    this.engine.options = settings;
    void loadFont(settings.font);
    this.view.apply(settings, this.site.isLight(), (entry) => this.isHighlighted(entry.message));
    this.check();
  }

  private tick(): void {
    if (!this.feed) return;
    this.engine.tick(performance.now());
    this.view.setStatus(this.engine.waiting, this.engine.skipped);
  }

  /** Both sites swap pages without reloading, so keep checking that we are in the right place. */
  private check(): void {
    const found = this.site.findList();
    this.showReturnButton(this.settings.enabled ? null : found);
    const list = this.settings.enabled ? found : null;
    const channel = channelName();
    if (this.feed && (this.feed.list !== list || channel !== this.channel)) this.detach();
    this.channel = channel;
    if (!list) return;
    if (!this.feed) this.attach(list);
    const container = this.site.container(list);
    if (this.view.host.parentElement !== container) container.append(this.view.host);
    this.hide(this.site.original(list));
  }

  /**
   * Kick pauses its chat while the mouse is over it, which would hold back our
   * messages too. Tell the page that the mouse has left when it is over Calm Chat.
   */
  private endHover(): void {
    const container = this.view.host.parentElement;
    container?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: container.parentElement }));
  }

  private showReturnButton(list: HTMLElement | null): void {
    const container = list && this.site.container(list);
    if (!container) this.returnButton.remove();
    else if (this.returnButton.parentElement !== container) container.append(this.returnButton);
  }

  private attach(list: HTMLElement): void {
    this.feed = new ChatFeed(this.site, list, {
      add: (id, message, row, backlog) => {
        this.rows.set(id, new WeakRef(row));
        if (this.rows.size > 2000) this.rows.delete(this.rows.keys().next().value!);
        const priority = this.isHighlighted(message) || message.author.toLowerCase() === this.channel;
        this.engine.push(id, message, performance.now(), { priority, immediate: backlog });
      },
      edit: (id, message) => this.engine.edit(id, message),
      delete: (id) => this.engine.delete(id),
    });
    this.feed.start();
  }

  private detach(): void {
    this.feed?.stop();
    this.feed = null;
    this.engine.clear();
    this.rows.clear();
    this.view.host.remove();
    this.hide(null);
  }

  private hide(el: HTMLElement | null): void {
    if (this.hidden !== el) this.hidden?.removeAttribute(HIDDEN);
    this.hidden = el;
    if (el && !el.hasAttribute(HIDDEN)) el.setAttribute(HIDDEN, "");
  }

  private isHighlighted(message: ChatMessage): boolean {
    return matchesHighlight(message, this.settings.highlights);
  }

  private openUser(id: number): void {
    const row = this.rows.get(id)?.deref();
    if (row?.isConnected) this.site.nameButton(row)?.click();
  }
}

const site = currentSite();
if (site) {
  let app: CalmChat | undefined;
  const apply = (settings: Settings) => (app ? app.apply(settings) : (app = new CalmChat(site, settings)));
  // Listen first, so a change made while the page loads is not lost.
  onSettingsChange(apply);
  void loadSettings().then(apply);
}
