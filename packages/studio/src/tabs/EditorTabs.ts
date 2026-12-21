// Import Third-party Dependencies
import {
  windowToggle,
  type EditorState
} from "@jolly-pixel/editor.host";
import "@jolly-pixel/ui/elements/tab";
import type {
  IconName,
  TabStatus
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type {
  EditorFrames,
  ScreenPoint
} from "./EditorFrames.ts";

// CONSTANTS
export const DEFAULT_TAB_CAP = 4;
export const HOME_TAB_ID = "studio:home";
const kTabTag = "jolly-tab";
const kFirstEditorIndex = 1;
const kTabStatus: Record<EditorState, TabStatus> = {
  booting: "busy",
  switching: "busy",
  ready: "idle",
  failed: "failed"
};

export type WindowMove =
  | "moved"
  | "returned"
  | "focused"
  | "unsaved"
  | "blocked"
  | "missing";

export interface EditorTabTitle {
  label: string;
  tooltip?: string;
}

export interface EditorTab extends EditorTabTitle {
  id: string;
  editor: string;
  url: string;
  icon?: IconName;
}

export interface ShellPage {
  id: string;
  label: string;
  icon: IconName;
  element: HTMLElement;
  /**
   * When false, `restorablePages` leaves the page out, so a reload does not
   * reopen it.
   * @default true
   */
  restored?: boolean;
}

export interface TabStrip extends HTMLElement {
  value: string;
}

export type TabItem = HTMLElementTagNameMap[typeof kTabTag];

export interface EditorTabsOptions {
  strip: TabStrip;
  frames: EditorFrames;
  /**
   * Shown when no editor tab is active, behind a fixed tab that cannot be
   * closed and does not count toward `cap`.
   */
  home: HTMLElement;
  /**
   * The fixed tab of `home`, with the value `HOME_TAB_ID`. The caller
   * renders it, so it shows before the tabs exist.
   */
  homeTab: TabItem;
  /**
   * Shell content opened on demand behind a closable tab that does not count
   * toward `cap`.
   * @default []
   */
  pages?: readonly ShellPage[];
  /**
   * @default DEFAULT_TAB_CAP
   */
  cap?: number;
  /**
   * Asked before the least recently activated tab is closed to make room.
   * @default always accepts
   */
  confirmEvict?: (
    tab: EditorTab,
    unsaved: boolean
  ) => boolean | Promise<boolean>;
  /**
   * Asked before the strip closes a tab its editor marked unsaved.
   * @default always accepts
   */
  confirmClose?: (tab: EditorTab) => boolean | Promise<boolean>;
  onChange?: () => void;
}

export interface EditorTabOpenOptions {
  /**
   * When false, the tab joins the strip without its frame, which loads on
   * first focus.
   * @default true
   */
  focus?: boolean;
  /**
   * When false, the tab opens past `cap` and closes no other.
   * @default true
   */
  evicts?: boolean;
}

interface TabItemProperties {
  label: string;
  icon: IconName | "";
  tooltip?: string;
  closable?: boolean;
}

interface OpenTab {
  tab: EditorTab;
  item: TabItem;
  ready: boolean;
  mirrors: boolean;
}

interface PageEntry {
  element: HTMLElement;
  item: TabItem;
  restored: boolean;
}

export class EditorTabs {
  readonly cap: number;

  #strip: TabStrip;
  #frames: EditorFrames;
  #confirmEvict: NonNullable<EditorTabsOptions["confirmEvict"]>;
  #confirmClose: NonNullable<EditorTabsOptions["confirmClose"]>;
  #onChange: (() => void) | undefined;
  #open = new Map<string, OpenTab>();
  #pages = new Map<string, PageEntry>();
  #active = HOME_TAB_ID;
  #history: string[] = [];
  #listening = new AbortController();
  #idleWaiters: Array<() => void> = [];

  constructor(
    options: EditorTabsOptions
  ) {
    this.cap = options.cap ?? DEFAULT_TAB_CAP;
    this.#strip = options.strip;
    this.#frames = options.frames;
    this.#confirmEvict = options.confirmEvict ?? (() => true);
    this.#confirmClose = options.confirmClose ?? (() => true);
    this.#onChange = options.onChange;

    const home: PageEntry = {
      element: options.home,
      item: options.homeTab,
      restored: true
    };
    this.#pages.set(HOME_TAB_ID, home);
    for (const page of options.pages ?? []) {
      this.#pages.set(page.id, {
        element: page.element,
        item: this.#createItem(page.id, {
          label: page.label,
          icon: page.icon,
          closable: true
        }),
        restored: page.restored ?? true
      });
    }
    this.#strip.prepend(home.item);
    this.#show(HOME_TAB_ID);

    const { signal } = this.#listening;
    this.#strip.addEventListener("jolly-tab-change", (event) => {
      this.focus(event.detail.value);
    }, { signal });
    this.#strip.addEventListener("jolly-tab-close", (event) => {
      void this.#closeAsked(event.detail.value);
    }, { signal });
    this.#strip.addEventListener("jolly-tab-reorder", (event) => {
      this.move(event.detail.value, event.detail.index);
    }, { signal });
  }

  get active(): string {
    return this.#active;
  }

  get size(): number {
    return this.#open.size;
  }

  get docked(): number {
    return this.#dockedEntries().length;
  }

  get unsaved(): boolean {
    return [...this.#open.values(), ...this.#pages.values()].some(
      (entry) => entry.item.modified
    );
  }

  ids(): string[] {
    return this.list().map((tab) => tab.id);
  }

  windowIds(): string[] {
    return this.ids().filter((id) => this.#frames.inWindow(id));
  }

  untilIdle(): Promise<void> {
    if (!this.#busy) {
      return Promise.resolve();
    }

    const { promise, resolve } = Promise.withResolvers<void>();
    this.#idleWaiters.push(resolve);

    return promise;
  }

  openPages(): string[] {
    return [...this.#pages.keys()].filter(
      (id) => id !== HOME_TAB_ID && this.#findItem(id) !== null
    );
  }

  restorablePages(): string[] {
    return this.openPages().filter((id) => this.#pages.get(id)?.restored === true);
  }

  list(): EditorTab[] {
    const items = [...this.#strip.children];

    return [...this.#open.values()]
      .sort((left, right) => items.indexOf(left.item) - items.indexOf(right.item))
      .map((entry) => entry.tab);
  }

  has(
    id: string
  ): boolean {
    return this.#open.has(id);
  }

  holds(
    id: string
  ): boolean {
    return this.#open.has(id) || this.#findItem(id) !== null;
  }

  async open(
    tab: EditorTab,
    options: EditorTabOpenOptions = {}
  ): Promise<boolean> {
    const { focus = true, evicts = true } = options;

    const cap = evicts ? this.cap : Infinity;

    while (!this.#open.has(tab.id) && this.docked >= cap) {
      const [victim] = this.#dockedEntries();
      if (
        victim === undefined ||
        !(await this.#confirmEvict(victim.tab, victim.item.modified))
      ) {
        return false;
      }
      this.close(victim.tab.id);
    }
    if (!this.#open.has(tab.id)) {
      this.#attach(this.#entry(tab));
    }
    if (focus) {
      return this.focus(tab.id);
    }
    this.#onChange?.();

    return true;
  }

  openPage(
    id: string,
    options: EditorTabOpenOptions = {}
  ): boolean {
    const { focus = true } = options;
    const page = this.#pages.get(id);
    if (page === undefined) {
      return false;
    }

    if (page.item.parentNode !== this.#strip) {
      this.#strip.append(page.item);
    }
    if (focus) {
      return this.focus(id);
    }
    this.#onChange?.();

    return true;
  }

  focus(
    id: string
  ): boolean {
    if (this.#findItem(id) === null) {
      return false;
    }

    const entry = this.#open.get(id);
    if (entry !== undefined) {
      this.#open.delete(id);
      this.#open.set(id, entry);
    }
    this.#show(id);
    this.#onChange?.();

    return true;
  }

  close(
    id: string
  ): boolean {
    const item = this.#findItem(id);
    if (item === null || id === HOME_TAB_ID) {
      return false;
    }

    item.remove();
    if (this.#open.delete(id)) {
      this.#frames.remove(id);
      this.#releaseIdleWaiters();
    }
    this.#history = this.#history.filter((other) => other !== id);
    if (this.#active === id) {
      this.focus(
        this.#history.findLast((other) => this.#findItem(other) !== null) ??
        HOME_TAB_ID
      );
    }
    else {
      this.#onChange?.();
    }

    return true;
  }

  openInWindow(
    tab: EditorTab,
    at: ScreenPoint | null = null
  ): WindowMove {
    return this.#moveToWindow(this.#open.get(tab.id) ?? this.#entry(tab), at);
  }

  toggleWindow(
    id: string
  ): WindowMove {
    if (this.moveBack(id)) {
      return "returned";
    }

    const entry = this.#open.get(id);

    return entry === undefined ? "missing" : this.#moveToWindow(entry, null);
  }

  moveBack(
    id: string
  ): boolean {
    return this.#frames.moveBack(id);
  }

  inWindow(
    id: string
  ): boolean {
    return this.#frames.inWindow(id);
  }

  reload(
    id: string
  ): boolean {
    const entry = this.#open.get(id);
    if (entry === undefined) {
      return false;
    }

    if (this.#frames.reloadWindow(id)) {
      this.markUnsaved(id, false);
    }
    else {
      this.#frames.remove(id);
      this.#reframe(entry);
    }

    return true;
  }

  markUnsaved(
    id: string,
    unsaved: boolean
  ): boolean {
    const item = this.#open.get(id)?.item ?? this.#pages.get(id)?.item;
    if (item === undefined) {
      return false;
    }

    item.modified = unsaved;

    return true;
  }

  markPageFailed(
    id: string,
    failed: boolean
  ): boolean {
    const item = this.#pages.get(id)?.item;
    if (item === undefined || id === HOME_TAB_ID) {
      return false;
    }

    item.status = failed ? "failed" : "idle";

    return true;
  }

  markState(
    id: string,
    state: EditorState
  ): boolean {
    const entry = this.#open.get(id);
    if (entry === undefined) {
      return false;
    }

    this.#setStatus(entry, kTabStatus[state]);
    entry.ready = state === "ready";
    if (state === "booting") {
      entry.mirrors = false;
    }

    return true;
  }

  markMirrored(
    id: string,
    mirrored: boolean
  ): boolean {
    const entry = this.#open.get(id);
    if (entry === undefined) {
      return false;
    }

    entry.mirrors = mirrored;

    return true;
  }

  viewUnsynced(
    id: string
  ): boolean {
    const entry = this.#open.get(id);

    return entry !== undefined && entry.ready && !entry.mirrors;
  }

  move(
    id: string,
    index: number
  ): boolean {
    const item = this.#findItem(id);
    if (item === null || id === HOME_TAB_ID) {
      return false;
    }

    const others = [...this.#strip.children].filter(
      (other) => other !== item
    );
    const reference = others[
      Math.max(index, kFirstEditorIndex)
    ] ?? null;
    this.#strip.insertBefore(item, reference);
    this.#onChange?.();

    return true;
  }

  relabel(
    id: string,
    title: EditorTabTitle
  ): boolean {
    const entry = this.#open.get(id);
    if (entry === undefined) {
      return false;
    }

    const { label, tooltip } = title;
    entry.tab = {
      ...entry.tab,
      label,
      tooltip
    };
    Object.assign(entry.item, {
      label,
      tooltip: tooltip ?? ""
    });
    this.#frames.retitle(id, label);

    return true;
  }

  dispose(): void {
    this.#listening.abort();
    for (const [id, entry] of this.#open) {
      entry.item.remove();
      this.#frames.remove(id);
    }
    this.#open.clear();
    for (const page of this.#pages.values()) {
      page.item.remove();
    }
    this.#active = HOME_TAB_ID;
    this.#history = [];
    this.#releaseIdleWaiters();
  }

  #setStatus(
    entry: OpenTab,
    status: TabStatus
  ): void {
    entry.item.status = status;
    entry.ready = false;
    this.#releaseIdleWaiters();
  }

  get #busy(): boolean {
    return [...this.#open.values()].some(
      (entry) => entry.item.status === "busy"
    );
  }

  #releaseIdleWaiters(): void {
    if (this.#busy) {
      return;
    }

    const waiters = this.#idleWaiters;
    this.#idleWaiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  }

  #entry(
    tab: EditorTab
  ): OpenTab {
    const item = this.#createItem(tab.id, {
      label: tab.label,
      tooltip: tab.tooltip ?? "",
      icon: tab.icon ?? "",
      closable: true
    });
    item.detachable = true;
    this.#decorate(item, false);

    return {
      tab,
      item,
      ready: false,
      mirrors: false
    };
  }

  #attach(
    entry: OpenTab
  ): void {
    this.#strip.append(entry.item);
    this.#open.set(entry.tab.id, entry);
  }

  #dockedEntries(): OpenTab[] {
    return [...this.#open.values()].filter(
      (entry) => !this.#frames.inWindow(entry.tab.id)
    );
  }

  #moveToWindow(
    entry: OpenTab,
    at: ScreenPoint | null
  ): WindowMove {
    const { id } = entry.tab;
    if (this.#frames.focusWindow(id)) {
      return "focused";
    }
    if (entry.item.modified) {
      return "unsaved";
    }
    if (!this.#frames.moveToWindow(entry.tab, () => this.#reframe(entry), at)) {
      return "blocked";
    }

    if (!this.#open.has(id)) {
      this.#attach(entry);
    }
    this.#setStatus(entry, kTabStatus.booting);
    this.#decorate(entry.item, true);
    this.#onChange?.();

    return "moved";
  }

  #decorate(
    item: TabItem,
    inWindow: boolean
  ): void {
    const { icon, label } = windowToggle(inWindow);
    item.action = icon;
    item.actionLabel = label;
    item.detached = inWindow;
  }

  #reframe(
    entry: OpenTab
  ): void {
    const { id } = entry.tab;
    this.markUnsaved(id, false);
    this.#decorate(entry.item, false);
    if (this.#active === id) {
      this.#show(id);
    }
    else {
      this.#setStatus(entry, "idle");
    }
    this.#onChange?.();
  }

  async #closeAsked(
    id: string
  ): Promise<void> {
    const entry = this.#open.get(id);
    if (entry?.item.modified && !(await this.#confirmClose(entry.tab))) {
      return;
    }

    this.close(id);
  }

  #createItem(
    id: string,
    properties: TabItemProperties
  ): TabItem {
    const item = document.createElement(kTabTag);
    Object.assign(item, {
      value: id,
      ...properties
    });

    return item;
  }

  #findItem(
    id: string
  ): HTMLElement | null {
    const item = this.#open.get(id)?.item ?? this.#pages.get(id)?.item;

    return item?.parentNode === this.#strip ? item : null;
  }

  #show(
    id: string
  ): void {
    this.#active = id;
    this.#history = [
      ...this.#history.filter((other) => other !== id),
      id
    ];
    this.#strip.value = id;
    for (const [pageId, page] of this.#pages) {
      page.element.hidden = pageId !== id;
    }
    if (this.#frames.show(this.#open.get(id)?.tab ?? null)) {
      this.markState(id, "booting");
    }
  }
}
