// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";

// Import Internal Dependencies
import {
  emitFieldEvent,
  type JollyChangeDetail
} from "../../field/events.ts";
import { readDetail } from "../../core/dom.ts";
import type { JollyOption } from "../../field/types.ts";
import type { Density } from "../../theme/types.ts";

import "../choice/Select.ts";

// CONSTANTS
const kOptions: JollyOption<Density>[] = [
  {
    value: "compact",
    label: "Compact"
  },
  {
    value: "default",
    label: "Default"
  },
  {
    value: "comfortable",
    label: "Comfortable"
  }
];

@customElement("jolly-density-control")
export class DensityControl extends LitElement {
  static override styles = css`
    :host {
      display: contents;
    }

    jolly-select {
      flex: 1 1 96px;
      min-width: 96px;
    }
  `;

  @property({ attribute: false })
  declare value: Density;

  @property({ type: String })
  declare label: string;

  constructor() {
    super();

    this.value = "default";
    this.label = "Density";
  }

  override render(): TemplateResult {
    return html`
      <jolly-select
        label=${this.label}
        .options=${kOptions}
        .value=${this.value}
        @jolly-change=${this.#onChange}
      ></jolly-select>
    `;
  }

  #onChange(
    event: Event
  ): void {
    const detail = readDetail<JollyChangeDetail<Density>>(event);
    if (detail === null) {
      return;
    }

    this.value = detail.value;
    emitFieldEvent(
      this,
      "jolly-change",
      detail.value
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-density-control": DensityControl;
  }
}
