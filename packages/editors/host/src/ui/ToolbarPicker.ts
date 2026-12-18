// Import Third-party Dependencies
import {
  css,
  html,
  type LitElement,
  type TemplateResult
} from "lit";
import {
  SearchQuery,
  readDetail,
  type JollyChangeDetail,
  type PopoverOpenCause,
  type Search
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/search";

// Import Internal Dependencies
import {
  ToolbarPopover,
  toolbarPopoverStyles,
  type ToolbarPopoverOptions
} from "./ToolbarPopover.ts";

export const toolbarPickerStyles = [
  toolbarPopoverStyles,
  css`
    .rows {
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: auto;
      scrollbar-width: thin;
    }

    .row {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-2, 8px);
      width: 100%;
      min-height: var(--jolly-row-height, 20px);
      padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
      border: 0;
      border-radius: var(--jolly-radius-sm, 4px);
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }

    .row:focus-visible {
      outline: 2px solid var(--jolly-focus-ring, #4f7cff);
      outline-offset: -2px;
    }

    .row:hover,
    .row:focus-visible {
      background: var(--jolly-control-bg-hover, #2a313d);
    }

    .row[aria-current="true"] {
      background: color-mix(
        in oklab,
        var(--jolly-accent-fill, #3b64e6) 22%,
        transparent
      );
    }

    .empty {
      margin: 0;
      padding: var(--jolly-space-2, 8px);
      color: var(--jolly-text-muted, #9aa3b0);
    }
  `
];

export type ToolbarPickerOptions = Pick<
  ToolbarPopoverOptions,
  "openOnHover" | "closeOnHoverLeave"
>;

export class ToolbarPicker {
  readonly #host: LitElement;
  readonly #popover: ToolbarPopover;
  #query = SearchQuery.EMPTY;

  constructor(
    host: LitElement,
    options: ToolbarPickerOptions = {}
  ) {
    this.#host = host;
    this.#popover = new ToolbarPopover(host, {
      ...options,
      onOpen: (cause) => this.#onOpen(cause),
      onPin: () => this.#focusContent()
    });
  }

  get query(): SearchQuery {
    return this.#query;
  }

  renderTrigger(
    title: string,
    disabled: boolean,
    content: TemplateResult
  ): TemplateResult {
    return this.#popover.renderTrigger({
      title,
      content,
      disabled
    });
  }

  renderPopover(
    label: string,
    content: TemplateResult
  ): TemplateResult {
    return this.#popover.renderPopover(label, content, this.#onKeyDown);
  }

  renderSearch(
    label: string
  ): TemplateResult {
    return html`
      <jolly-search
        label=${label}
        placeholder="Search"
        @jolly-input=${this.#onSearchInput}
        @jolly-change=${stopPropagation}
      ></jolly-search>
    `;
  }

  pick<TValue>(
    value: TValue,
    current: TValue
  ): void {
    this.close();
    if (value !== current) {
      this.#host.dispatchEvent(new CustomEvent("jolly-change", {
        detail: { value }
      }));
    }
  }

  close(): void {
    this.#popover.close();
  }

  #search(): Search | null {
    return this.#host.renderRoot.querySelector<Search>("jolly-search");
  }

  #onOpen(
    cause: PopoverOpenCause
  ): void {
    const search = this.#search();
    if (search !== null) {
      this.#query = SearchQuery.EMPTY;
      search.value = "";
      this.#host.requestUpdate();
    }
    if (cause === "invoke") {
      this.#focusContent();
    }
  }

  #focusContent(): void {
    const search = this.#search();
    if (search === null) {
      this.#host.renderRoot.querySelector<HTMLElement>(".row[aria-current]")?.focus();
    }
    else {
      search.focus();
    }
  }

  readonly #onSearchInput = (
    event: Event
  ): void => {
    event.stopPropagation();
    const detail = readDetail<JollyChangeDetail<string>>(event);
    if (detail !== null) {
      this.#query = new SearchQuery(detail.value);
      this.#host.requestUpdate();
    }
  };

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    const search = this.#search();
    const rows = [...this.#host.renderRoot.querySelectorAll<HTMLElement>(".row")];
    if (event.key === "Enter" && search !== null && event.target === search) {
      event.preventDefault();
      rows[0]?.click();

      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }

    const stops = search === null ? rows : [search, ...rows];
    const index = stops.findIndex((stop) => stop === event.target);
    const next = Math.min(
      Math.max(index + (event.key === "ArrowDown" ? 1 : -1), 0),
      stops.length - 1
    );
    if (next < 0 || (next === index && event.target === search)) {
      return;
    }

    event.preventDefault();
    stops[next].focus();
  };
}

function stopPropagation(
  event: Event
): void {
  event.stopPropagation();
}
