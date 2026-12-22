// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";

// Import Internal Dependencies
import "../../icon/Icon.ts";

@customElement("jolly-figure")
export class FigureElement extends LitElement {
  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }

    :host([hidden]) {
      display: none;
    }

    .label {
      color: var(--jolly-text-muted);
    }

    jolly-icon {
      --jolly-icon-size: 12px;

      vertical-align: -2px;
    }

    .value {
      color: var(--jolly-figure-ink, var(--jolly-text));
      font-size: var(--jolly-figure-size, calc(var(--jolly-font-size, 11px) + 3px));
      font-variant-numeric: var(--jolly-font-numeric, tabular-nums);
      font-weight: 700;
      line-height: 1.2;
    }
  `;

  @property({ type: String })
  declare label: string;

  @property({ type: String })
  declare value: string;

  @property({ type: String })
  declare hint: string;

  constructor() {
    super();

    this.label = "";
    this.value = "";
    this.hint = "";
  }

  override render(): TemplateResult {
    return html`
      <div title=${this.hint === "" ? nothing : this.hint}>
        <div class="label" part="label">
          ${this.label}
          ${this.hint === "" ?
            nothing :
            html`<jolly-icon name="info" aria-hidden="true"></jolly-icon>`}
        </div>
        <div class="value" part="value">${this.value}</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-figure": FigureElement;
  }
}
