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
import { JollyField } from "../field/JollyField.ts";
import { buttonGroupStyles } from "./ButtonGroup.styles.ts";
import { nextEnabledIndex } from "./roving.ts";
import type { JollyOption } from "./types.ts";
import { RovingFocus } from "../interaction/focus/RovingFocus.ts";

export interface ButtonGroupDefaults {
  layout: "segmented" | "grid" | "tiles" | "strip";
  columns: number;
}

// CONSTANTS
const kArrowSteps: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1
};

const kNoStep = 0;

@customElement("jolly-button-group")
export class ButtonGroup<TValue> extends JollyField<TValue> {
  static readonly Defaults: ButtonGroupDefaults = {
    layout: "segmented",
    columns: 0
  };

  static override styles = [
    ...JollyField.styles,
    buttonGroupStyles
  ];

  @property({ attribute: false })
  declare options: JollyOption<TValue>[];

  @property({ type: String, reflect: true })
  declare layout: ButtonGroupDefaults["layout"];

  @property({ type: Number })
  declare columns: number;

  @property({
    type: Boolean,
    reflect: true,
    attribute: "icon-only"
  })
  declare iconOnly: boolean;

  #roving = new RovingFocus(this, ".segment");

  constructor() {
    super();

    this.options = [];
    this.layout = ButtonGroup.Defaults.layout;
    this.columns = ButtonGroup.Defaults.columns;
    this.iconOnly = false;
  }

  protected renderValue(): TemplateResult {
    const columns = this.layout === "grid" && this.columns > 0
      ? `grid-template-columns: repeat(${this.columns}, 1fr)`
      : nothing;

    return html`
      <div
        class="group"
        role="radiogroup"
        aria-label=${this.label || this.getAttribute("aria-label") || nothing}
        aria-readonly=${this.readonlyAria}
        aria-disabled=${this.lockedAria}
        aria-description=${this.controlDescription}
        style=${columns}
        @keydown=${this.#onKeyDown}
      >
        ${this.options.map(
          (option, index) => this.#renderOption(option, index)
        )}
      </div>
    `;
  }

  #renderOption(
    option: JollyOption<TValue>,
    index: number
  ): TemplateResult {
    const selected = this.#selectedIndex === index;

    return html`
      <button
        type="button"
        role="radio"
        class="segment"
        data-index=${index}
        aria-checked=${selected ? "true" : "false"}
        title=${option.label}
        tabindex=${this.#rovingTabIndex(index)}
        ?disabled=${this.disabled || option.disabled === true}
        @click=${() => this.#select(index)}
      >
        ${option.icon === undefined
          ? nothing
          : html`<jolly-icon name=${option.icon}></jolly-icon>`}
        <span class="segment-label">${option.label}</span>
        ${this.layout === "tiles" && option.caption !== undefined
          ? html`<span class="segment-caption">${option.caption}</span>`
          : nothing}
      </button>
    `;
  }

  get #selectedIndex(): number {
    const current = this.concreteValue;
    if (current === undefined) {
      return -1;
    }

    return this.options.findIndex(
      (option) => this.valuesEqual(option.value, current)
    );
  }

  #rovingTabIndex(
    index: number
  ): number {
    const selected = this.#selectedIndex;
    if (selected !== -1) {
      return selected === index ? 0 : -1;
    }

    const first = this.options.findIndex(
      (option) => option.disabled !== true
    );

    return first === index ? 0 : -1;
  }

  #onKeyDown(
    event: KeyboardEvent
  ): void {
    const step = arrowStep(event.key);
    if (step === kNoStep) {
      return;
    }

    const from = this.#selectedIndex === -1 ? 0 : this.#selectedIndex;
    const next = nextEnabledIndex(
      this.options.map((option) => option.disabled !== true),
      from,
      step
    );

    if (next === -1) {
      return;
    }

    event.preventDefault();
    this.#select(next);
    this.#roving.focus(next);
  }

  #select(
    index: number
  ): void {
    const option = this.options[index];
    if (
      option === undefined ||
      option.disabled === true ||
      !this.editable
    ) {
      return;
    }

    this.emitChange(option.value);
  }
}

function arrowStep(
  key: string
): number {
  return kArrowSteps[key] ?? kNoStep;
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-button-group": ButtonGroup<unknown>;
  }
}
