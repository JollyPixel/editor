// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  query,
  state
} from "lit/decorators.js";
import { PopoverController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import { closestElement } from "./closestElement.ts";

export interface MarkdownLinkActions {
  link(url: string): void;
  unlink(): void;
  cancelled(): void;
}

// CONSTANTS
const kHighlight = "markdown-link";

export class MarkdownLinkField extends LitElement {
  static override styles = css`
    :host {
      --jolly-control-height: 28px;

      display: contents;
    }

    [popover] {
      position: fixed;
      inset: auto;
      width: min(360px, calc(100vw - 2 * var(--jolly-space-2)));
      margin: 0;
      padding: var(--jolly-space-1);
      border: 0;
      border-radius: var(--jolly-radius-md);
      background: var(--jolly-surface-raised);
      box-shadow: var(--jolly-shadow-floating);
      color: var(--jolly-text);
      font-family: var(--jolly-font-family);
      font-size: 13px;
    }

    form {
      display: flex;
      gap: var(--jolly-space-1);
    }

    input {
      flex: 1;
      box-sizing: border-box;
      min-width: 0;
      height: var(--jolly-control-height);
      padding-inline: var(--jolly-space-2);
      border: 0;
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-control-bg);
      color: inherit;
      font: inherit;
    }

    input:focus-visible {
      outline: none;
      background: var(--jolly-control-bg-focus);
    }
  `;

  actions: MarkdownLinkActions | null = null;

  @state()
  declare _url: string | null;

  @query("[popover]")
  declare _popover: HTMLElement;

  @query("input")
  declare _input: HTMLInputElement;

  #range: Range | null = null;

  #popup = new PopoverController(this, {
    anchor: () => this.#anchor,
    popover: () => this._popover,
    onCancel: () => this.actions?.cancelled(),
    onClose: () => CSS.highlights?.delete(kHighlight)
  });

  constructor() {
    super();
    this._url = null;
  }

  open(
    range: Range,
    url: string | null
  ): void {
    this.#range = range;
    this._url = url;
    this.performUpdate();
    this._input.value = url ?? "";
    CSS.highlights?.set(kHighlight, new Highlight(range));
    this.#popup.show();
    this._input.focus();
    this._input.select();
  }

  get #anchor(): DOMRect | null {
    if (this.#range === null) {
      return null;
    }

    const words = this.#range.getBoundingClientRect();
    const line = closestElement(this.#range.startContainer, "*");

    return words.height === 0 && line !== null ? line.getBoundingClientRect() : words;
  }

  override render(): TemplateResult {
    return html`
      <div
        popover
        @beforetoggle=${this.#popup.onBeforeToggle}
        @toggle=${this.#popup.onToggle}
      >
        <form @submit=${this.#apply}>
          <input
            type="text"
            inputmode="url"
            placeholder="https://"
            spellcheck="false"
            aria-label="Link address"
          >
          <jolly-button type="submit">Apply</jolly-button>
          ${this._url === null ?
            nothing :
            html`<jolly-button @click=${this.#remove}>Remove</jolly-button>`}
        </form>
      </div>
    `;
  }

  readonly #apply = (
    event: SubmitEvent
  ): void => {
    event.preventDefault();
    const url = this._input.value.trim();
    this.#popup.hide();
    if (url !== "") {
      this.actions?.link(url);
    }
    else if (this._url === null) {
      this.actions?.cancelled();
    }
    else {
      this.actions?.unlink();
    }
  };

  readonly #remove = (): void => {
    this.#popup.hide();
    this.actions?.unlink();
  };
}

customElements.define("jolly-markdown-link-field", MarkdownLinkField);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-markdown-link-field": MarkdownLinkField;
  }
}
