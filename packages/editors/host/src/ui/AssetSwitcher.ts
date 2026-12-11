// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult
} from "lit";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  matchingChoices,
  type AssetChoice
} from "./assetChoices.ts";
import {
  ToolbarPicker,
  toolbarPickerStyles
} from "./ToolbarPicker.ts";

export class AssetSwitcher extends LitElement {
  static override properties: PropertyDeclarations = {
    choices: { attribute: false },
    current: { type: String },
    disabled: { type: Boolean, reflect: true }
  };

  static override styles = [
    toolbarPickerStyles,
    css`
      :host {
        display: inline-flex;
        min-width: 0;
      }

      .trigger .directory {
        overflow: hidden;
        flex: 0 1 auto;
        min-width: 0;
        color: var(--jolly-text-muted, #9aa3b0);
        text-overflow: ellipsis;
      }

      .trigger .name {
        overflow: hidden;
        flex: 0 1 auto;
        min-width: 2ch;
        font-weight: 600;
        text-overflow: ellipsis;
      }

      .chevron {
        --jolly-icon-size: 10px;

        flex: none;
        color: var(--jolly-text-muted, #9aa3b0);
        transform: rotate(90deg);
      }

      .row {
        justify-content: space-between;
      }

      .row .directory {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      @container (width < 560px) {
        .trigger .directory {
          display: none;
        }
      }
    `
  ];

  declare choices: readonly AssetChoice[];
  declare current: string;
  declare disabled: boolean;

  #picker = new ToolbarPicker(this);

  constructor() {
    super();
    this.choices = [];
    this.current = "";
    this.disabled = false;
  }

  override render(): TemplateResult {
    const current = this.choices.find((choice) => choice.id === this.current);
    const matches = matchingChoices(this.choices, this.#picker.query);

    return html`
      ${this.#picker.renderTrigger("Switch asset", this.disabled, html`
        <span class="directory">${current?.directory ?? ""}</span>
        <span class="name">${current?.name ?? this.current}</span>
        <jolly-icon class="chevron" name="chevron"></jolly-icon>
      `)}
      ${this.#picker.renderPopover("Switch asset", html`
        ${this.#picker.renderSearch("Search assets")}
        <div class="rows">
          ${matches.map((choice) => this.#renderChoice(choice))}
          ${matches.length === 0 ? html`<p class="empty">No asset matches.</p>` : nothing}
        </div>
      `)}
    `;
  }

  #renderChoice(
    choice: AssetChoice
  ): TemplateResult {
    return html`
      <button
        class="row"
        type="button"
        data-id=${choice.id}
        aria-current=${choice.id === this.current ? "true" : nothing}
        @click=${() => this.#picker.pick(choice.id, this.current)}
      >
        <span>${choice.name}</span>
        <span class="directory muted">${choice.directory}</span>
      </button>
    `;
  }
}

customElements.define("jolly-editor-asset-switcher", AssetSwitcher);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-asset-switcher": AssetSwitcher;
  }
}
