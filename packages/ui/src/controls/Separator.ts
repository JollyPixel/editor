// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";

// Import Internal Dependencies
import { separatorStyles } from "./Separator.styles.ts";
import { hiddenStyles } from "../theme/styles/hiddenStyles.ts";

@customElement("jolly-separator")
export class Separator extends LitElement {
  static override styles = [
    separatorStyles,
    hiddenStyles
  ];

  @property({ type: String })
  declare label: string;

  @property({ type: String })
  declare description: string;

  constructor() {
    super();

    this.label = "";
    this.description = "";
  }

  override render(): TemplateResult {
    return html`
      <div class="row">
        ${this.#renderRule()}
        <slot name="actions"></slot>
      </div>
      ${this.description === "" ?
        nothing :
        html`<p class="description">${this.description}</p>`}
    `;
  }

  #renderRule(): TemplateResult {
    if (this.label === "") {
      return html`
        <div class="unlabelled" role="separator">
          <span class="rule" aria-hidden="true"></span>
        </div>
      `;
    }

    return html`
      <div class="labelled" role="separator" aria-label=${this.label}>
        <span class="rule" aria-hidden="true"></span>
        <span class="caption">${this.label}</span>
        <span class="rule" aria-hidden="true"></span>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-separator": Separator;
  }
}
