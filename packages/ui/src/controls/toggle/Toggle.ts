// Import Third-party Dependencies
import {
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";

// Import Internal Dependencies
import { BooleanField } from "../../field/BooleanField.ts";
import { toggleStyles } from "./Toggle.styles.ts";
import { revealOverflowTitle } from "../../interaction/overflowTitle.ts";
import type { IconName } from "../../icon/registry.ts";
import "../../icon/Icon.ts";

@customElement("jolly-toggle")
export class Toggle extends BooleanField {
  static override styles = [
    ...BooleanField.styles,
    toggleStyles
  ];

  @property({ type: String })
  declare icon?: IconName;

  protected override get hasLabelColumn(): boolean {
    return false;
  }

  protected renderValue(): TemplateResult {
    return html`
      <label class="toggle">
        <span class="lead">
          ${this.icon === undefined ?
            nothing :
            html`<jolly-icon name=${this.icon}></jolly-icon>`}
          <span
            class="text"
            @pointerenter=${revealOverflowTitle}
          >${this.label}</span>
        </span>
        ${this.renderInput()}
        <span class="switch" aria-hidden="true"></span>
      </label>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-toggle": Toggle;
  }
}
