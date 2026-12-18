// Import Third-party Dependencies
import {
  css,
  html,
  type LitElement,
  type TemplateResult
} from "lit";
import {
  PopoverController,
  SearchQuery,
  readDetail,
  type JollyChangeDetail,
  type PopoverControllerOptions,
  type PopoverOpenCause,
  type Search
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/search";

// Import Internal Dependencies
import { EDITOR_TOOLBAR_POPOVER_GAP } from "./toolbarViewStyles.ts";

// CONSTANTS
const kPopoverId = "picker";

export const toolbarPickerStyles = css`
  .trigger {
    display: inline-flex;
    box-sizing: border-box;
    align-items: center;
    gap: var(--jolly-space-1, 4px);
    min-width: 0;
    max-width: 100%;
    height: var(
      --jolly-editor-toolbar-control-height,
      var(--jolly-row-height, 20px)
    );
    padding: 0 var(--jolly-space-1, 4px);
    border: 0;
    border-radius: var(--jolly-radius-sm, 4px);
    background: transparent;
    color: inherit;
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
  }

  .trigger:hover,
  .trigger[aria-expanded="true"] {
    background: var(--jolly-control-bg-hover, #2a313d);
  }

  .trigger:focus-visible,
  .row:focus-visible {
    outline: 2px solid var(--jolly-focus-ring, #4f7cff);
    outline-offset: -2px;
  }

  .trigger:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .popover {
    position: fixed;
    inset: auto;
    box-sizing: border-box;
    width: 300px;
    max-height: min(420px, 70vh);
    margin: 0;
    padding: var(--jolly-space-1, 4px);
    border: none;
    border-radius: var(--jolly-radius-md, 6px);
    background: var(--jolly-surface-raised, Canvas);
    box-shadow: var(--jolly-shadow-overlay);
    color: var(--jolly-text, CanvasText);
    font: inherit;
  }

  .popover:popover-open {
    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-1, 4px);
  }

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

  .muted {
    color: var(--jolly-text-muted, #9aa3b0);
  }

  .empty {
    margin: 0;
    padding: var(--jolly-space-2, 8px);
    color: var(--jolly-text-muted, #9aa3b0);
  }
`;

export type ToolbarPickerOptions = Pick<
  PopoverControllerOptions,
  "openOnHover" | "closeOnHoverLeave"
>;

export class ToolbarPicker {
  readonly #host: LitElement;
  readonly #popup: PopoverController;
  #query = SearchQuery.EMPTY;

  constructor(
    host: LitElement,
    options: ToolbarPickerOptions = {}
  ) {
    this.#host = host;
    this.#popup = new PopoverController(host, {
      gap: EDITOR_TOOLBAR_POPOVER_GAP,
      ...options,
      anchor: () => host.renderRoot.querySelector<HTMLElement>(".trigger"),
      popover: () => host.renderRoot.querySelector<HTMLElement>(".popover"),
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
    return html`
      <button
        class="trigger"
        type="button"
        popovertarget=${kPopoverId}
        title=${title}
        aria-haspopup="dialog"
        aria-expanded=${this.#popup.open}
        ?disabled=${disabled}
        @pointerenter=${this.#popup.onPointerEnter}
        @pointerleave=${this.#popup.onPointerLeave}
      >${content}</button>
    `;
  }

  renderPopover(
    label: string,
    content: TemplateResult
  ): TemplateResult {
    return html`
      <div
        class="popover"
        id=${kPopoverId}
        popover
        role="dialog"
        aria-label=${label}
        @beforetoggle=${this.#popup.onBeforeToggle}
        @toggle=${this.#popup.onToggle}
        @pointerenter=${this.#popup.onPointerEnter}
        @pointerleave=${this.#popup.onPointerLeave}
        @keydown=${this.#onKeyDown}
      >${content}</div>
    `;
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
    if (this.#popup.open) {
      this.#popup.hide();
    }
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
