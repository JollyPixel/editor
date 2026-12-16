// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query,
  state
} from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";
import "@jolly-pixel/editor.script/markdown";
import {
  SearchQuery,
  type ContextMenuItem
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/message";
import "@jolly-pixel/ui/elements/search";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { BrowserState } from "../../browser/BrowserState.ts";
import { cardRailStyles } from "../cardRailStyles.ts";
import { cardStyles } from "../cardStyles.ts";
import { navMenuStyles } from "../navMenuStyles.ts";
import { navRowStyles } from "../navRowStyles.ts";
import {
  DocsLibrary,
  type DocsBook,
  type DocsPage,
  type DocsPlace,
  type DocsSection
} from "./DocsLibrary.ts";
import { DocsZoom } from "./DocsZoom.ts";

type DocsView =
  | { readonly state: "empty"; readonly place?: undefined; }
  | { readonly state: "loading"; readonly place: DocsPlace; }
  | { readonly state: "failed"; readonly place: DocsPlace; readonly reason: string; }
  | { readonly state: "ready"; readonly place: DocsPlace; readonly markdown: string; };

@customElement("studio-docs")
export class StudioDocs extends LitElement {
  static override styles = [cardStyles, cardRailStyles, navRowStyles, navMenuStyles, css`
    :host {
      display: flex;
      gap: var(--studio-gutter);
      width: 100%;
      height: 100%;

      --docs-chevron-size: 10px;
    }

    :host([hidden]) {
      display: none;
    }

    .menu-head {
      display: flex;
      flex: 0 0 auto;
      flex-direction: column;
      gap: var(--jolly-space-1);
      padding: var(--jolly-space-1) var(--jolly-space-1) 0;
    }

    .book {
      min-height: 30px;
      background: var(--jolly-control-bg);
      font-weight: 600;
    }

    .chevron {
      flex: 0 0 auto;
      color: var(--jolly-text-muted);
      transition: transform var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease);

      --jolly-icon-size: var(--docs-chevron-size);
    }

    .book .chevron {
      margin-inline-start: auto;
      transform: rotate(90deg);
    }

    .fold {
      color: var(--jolly-text-muted);
      font-size: 0.85em;
      font-weight: 600;
    }

    .fold[aria-expanded="true"] .chevron {
      transform: rotate(90deg);
    }

    nav ul ul {
      padding: 0;
    }

    nav ul ul .nav-row {
      padding-inline-start: calc(var(--jolly-space-2) * 2 + var(--docs-chevron-size));
    }

    .nav-row small {
      flex: 0 0 auto;
      margin-inline-start: auto;
      color: var(--jolly-text-muted);
      font-size: 0.85em;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }

    .no-match {
      margin: 0;
      padding: var(--jolly-space-1) var(--jolly-space-3);
      color: var(--jolly-text-muted);
    }

    @media (prefers-reduced-motion: reduce) {
      .chevron {
        transition: none;
      }
    }

    section.card {
      flex: 1 1 auto;
    }

    .zoom-level {
      width: 30px;
      padding: var(--jolly-space-1) 0;
      border: none;
      border-radius: var(--jolly-radius-sm);
      background: none;
      color: var(--jolly-text-muted);
      font: inherit;
      font-size: 10px;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }

    .zoom-level:hover {
      background: var(--jolly-control-bg-hover);
      color: var(--jolly-text);
    }

    .zoom-level:focus-visible {
      outline: 2px solid var(--jolly-focus-ring);
      outline-offset: -2px;
    }

    jolly-markdown {
      font-size: calc(1.25em * var(--docs-zoom));
    }

    jolly-markdown::part(article) {
      max-width: clamp(80ch, 75%, 110ch);
      margin-inline: auto;
    }
  `];

  @property({ attribute: false })
  declare library: DocsLibrary;

  @property({ attribute: false })
  declare browserState: BrowserState;

  @state()
  declare _view: DocsView;

  @state()
  declare _query: SearchQuery;

  @state()
  declare _expanded: ReadonlySet<DocsSection>;

  @query(".card-body")
  declare _body: HTMLElement | null;

  @query("jolly-context-menu")
  declare _bookMenu: HTMLElementTagNameMap["jolly-context-menu"] | null;

  @query("jolly-search")
  declare _search: HTMLElementTagNameMap["jolly-search"] | null;

  #visited = new Map<DocsBook, DocsPage>();

  constructor() {
    super();
    this.library = DocsLibrary.EMPTY;
    this.browserState = new BrowserState();
    this._view = { state: "empty" };
    this._query = SearchQuery.EMPTY;
    this._expanded = new Set();
  }

  get page(): string {
    return this.browserState.docsPage;
  }

  set page(
    id: string
  ) {
    this.browserState.docsPage = id;
    this.requestUpdate();
  }

  get zoom(): DocsZoom {
    return this.browserState.docsZoom;
  }

  set zoom(
    zoom: DocsZoom
  ) {
    this.browserState.docsZoom = zoom;
    this.requestUpdate();
  }

  protected override willUpdate(): void {
    const place = this.#current();
    if (place === this._view.place) {
      return;
    }

    if (place === undefined) {
      this._view = { state: "empty" };

      return;
    }

    this.#visited.set(place.book, place.page);
    if (place.section !== undefined) {
      this._expanded = new Set(this._expanded).add(place.section);
    }

    this._view = { state: "loading", place };
    void this.#load(place);
  }

  protected override updated(
    changed: PropertyValues<this>
  ): void {
    const previous = changed.get("_view");
    if (previous !== undefined && previous.place !== this._view.place) {
      this._body?.scrollTo({ top: 0 });
    }
  }

  override render(): TemplateResult {
    const { place } = this._view;

    return html`
      <div class="card menu">
        ${place === undefined ? nothing : this.#menu(place)}
      </div>
      <section class="card" aria-label=${place?.page.title ?? "Docs"}>
        <div
          class="card-body railed"
          style=${styleMap({ "--docs-zoom": String(this.zoom.percent / 100) })}
        >
          <div class="rail" role="group" aria-label="Text size">
            ${place === undefined ? nothing : this.#zoomControls(this.zoom)}
          </div>
          <div class="rail-page">${this.#body(this._view)}</div>
        </div>
      </section>
    `;
  }

  #zoomControls(
    zoom: DocsZoom
  ): TemplateResult {
    const { larger, smaller } = zoom;

    return html`
      <jolly-button
        icon="zoom-in"
        icon-only
        label="Larger text"
        title="Larger text"
        ?disabled=${larger === null}
        @click=${() => this.#zoomTo(larger)}
      ></jolly-button>
      <button
        class="zoom-level"
        type="button"
        aria-label="Reset text size, ${zoom.percent}%"
        title="Reset text size"
        @click=${() => this.#zoomTo(DocsZoom.DEFAULT)}
      >${zoom.percent}%</button>
      <jolly-button
        icon="zoom-out"
        icon-only
        label="Smaller text"
        title="Smaller text"
        ?disabled=${smaller === null}
        @click=${() => this.#zoomTo(smaller)}
      ></jolly-button>
    `;
  }

  async #zoomTo(
    zoom: DocsZoom | null
  ): Promise<void> {
    const body = this._body;
    if (zoom === null || body === null) {
      return;
    }

    const read = body.scrollTop / body.scrollHeight;
    this.zoom = zoom;
    await this.updateComplete;
    body.scrollTop = read * body.scrollHeight;
  }

  #menu(
    current: DocsPlace
  ): TemplateResult {
    const items = this.library.openings.map((opening): ContextMenuItem => {
      const { book } = opening;
      const page = this.#visited.get(book) ?? opening.page;
      const item = {
        id: page.id,
        label: book.label
      };

      return book === current.book ? { ...item, icon: "check" } : item;
    });

    return html`
      <div class="menu-head">
        <button
          class="nav-row book"
          type="button"
          aria-haspopup="menu"
          @click=${this.#openBookMenu}
        >
          <span>${current.book.label}</span>
          <jolly-icon class="chevron" name="chevron"></jolly-icon>
        </button>
        <jolly-context-menu
          label="Documentation books"
          .items=${items}
          @jolly-context-action=${this.#onBookAction}
        ></jolly-context-menu>
        <jolly-search
          placeholder="Filter pages"
          label="Filter pages"
          @jolly-input=${this.#onFilter}
        ></jolly-search>
      </div>
      <nav aria-label="Documentation pages">
        ${this._query.isEmpty ?
          this.#book(current.book, current.page) :
          this.#matches(current.page)}
      </nav>
    `;
  }

  #book(
    book: DocsBook,
    current: DocsPage
  ): TemplateResult {
    return html`
      <ul>
        ${book.pages.map((page) => this.#row(page, current))}
        ${book.sections.map((section) => this.#fold(section, current))}
      </ul>
    `;
  }

  #fold(
    section: DocsSection,
    current: DocsPage
  ): TemplateResult {
    const open = this._expanded.has(section);

    return html`
      <li>
        <button
          class="nav-row fold"
          type="button"
          aria-expanded=${open}
          @click=${() => this.#toggle(section)}
        >
          <jolly-icon class="chevron" name="chevron"></jolly-icon>
          <span>${section.label}</span>
          <small>${section.pages.length}</small>
        </button>
        ${open ?
          html`<ul>${section.pages.map((page) => this.#row(page, current))}</ul>` :
          nothing}
      </li>
    `;
  }

  #matches(
    current: DocsPage
  ): TemplateResult {
    const places = this.library.search(this._query);
    if (places.length === 0) {
      return html`<p class="no-match">No page matches.</p>`;
    }

    return html`
      <ul>
        ${places.map((place) => this.#row(place.page, current, place.book.label))}
      </ul>
    `;
  }

  #row(
    page: DocsPage,
    current: DocsPage,
    detail?: string
  ): TemplateResult {
    return html`
      <li>
        <button
          class="nav-row"
          type="button"
          aria-current=${page === current ? "page" : nothing}
          @click=${() => this.#show(page)}
        >
          <span>${page.title}</span>
          ${detail === undefined ? nothing : html`<small>${detail}</small>`}
        </button>
      </li>
    `;
  }

  #body(
    view: DocsView
  ): TemplateResult | typeof nothing {
    switch (view.state) {
      case "empty":
        return html`<jolly-message flush>No documentation was built into this studio.</jolly-message>`;
      case "loading":
        return nothing;
      case "failed": {
        const { title } = view.place.page;

        return html`<jolly-message flush>Could not load ${title}: ${view.reason}</jolly-message>`;
      }
      case "ready":
        return html`
          <jolly-markdown
            .markdown=${view.markdown}
            @click=${(event: MouseEvent) => this.#followLink(event, view.place.page)}
          ></jolly-markdown>
        `;
    }
  }

  #current(): DocsPlace | undefined {
    return this.library.find(this.page) ?? this.library.first;
  }

  #show(
    page: DocsPage
  ): void {
    this.page = page.id;
  }

  #toggle(
    section: DocsSection
  ): void {
    const expanded = new Set(this._expanded);
    if (!expanded.delete(section)) {
      expanded.add(section);
    }
    this._expanded = expanded;
  }

  readonly #openBookMenu = (
    event: MouseEvent
  ): void => {
    if (event.currentTarget instanceof HTMLElement) {
      this._bookMenu?.openBelow(event.currentTarget);
    }
  };

  readonly #onBookAction = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    this._search?.clear();
    this.page = event.detail.id;
  };

  readonly #onFilter = (
    event: CustomEvent<{ value: string; }>
  ): void => {
    this._query = new SearchQuery(event.detail.value);
  };

  async #load(
    place: DocsPlace
  ): Promise<void> {
    let view: DocsView;
    try {
      view = {
        state: "ready",
        place,
        markdown: await place.page.load()
      };
    }
    catch (error) {
      view = {
        state: "failed",
        place,
        reason: errorMessage(error)
      };
    }

    if (this._view.place === place) {
      this._view = view;
    }
  }

  #followLink(
    event: MouseEvent,
    from: DocsPage
  ): void {
    const link = event.composedPath()
      .find((target) => target instanceof HTMLAnchorElement);
    const href = link?.getAttribute("href") ?? null;
    if (href === null) {
      return;
    }

    const target = this.library.link(from, href);
    if (target === "external") {
      return;
    }

    event.preventDefault();
    if (target !== "missing") {
      this.#show(target);
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-docs": StudioDocs;
  }
}
