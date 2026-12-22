// Import Third-party Dependencies
import {
  Easing as EasingCurve,
  type EasingJSON
} from "@jolly-pixel/math";
import {
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query
} from "lit/decorators.js";

// Import Internal Dependencies
import { JollyField } from "../../field/JollyField.ts";
import {
  isMixed,
  MIXED_PLACEHOLDER,
  type FieldValue
} from "../../field/mixed.ts";
import type { JollyChangeDetail } from "../../field/events.ts";
import { PopoverController } from "../../interaction/popover/PopoverController.ts";
import { readDetail } from "../../core/dom.ts";
import { EasingGraph } from "./EasingGraph.ts";
import { describeEasing } from "./parameters.ts";
import { easingStyles } from "./Easing.styles.ts";
import {
  EasingEditor,
  type EasingEditorDefaults
} from "./EasingEditor.ts";

// CONSTANTS
const kThumbnailFrame = {
  width: 28,
  height: 16,
  inset: 1.5
};
const kThumbnailPadding = 0.05;

export type EasingDefaults = EasingEditorDefaults;

@customElement("jolly-easing")
export class Easing extends JollyField<EasingJSON> {
  static readonly Defaults: EasingDefaults = {
    value: EasingEditor.Defaults.value
  };

  static override styles = [
    ...JollyField.styles,
    easingStyles
  ];

  @property({
    attribute: false,
    hasChanged: easingHasChanged
  })
  declare value: FieldValue<EasingJSON>;

  @query(".trigger")
  declare _trigger: HTMLButtonElement;

  @query(".popover")
  declare _popover: HTMLElement;

  @query(".editor")
  declare _editor: EasingEditor;

  #valueAtOpen: EasingJSON | null = null;

  #popup = new PopoverController(this, {
    anchor: () => this._trigger,
    popover: () => this._popover,
    onOpen: () => {
      this.#valueAtOpen = this.concreteValue ?? null;
      this._editor.focus();
    },
    onClose: () => {
      this.#valueAtOpen = null;
    },
    onCancel: () => this.#revert()
  });

  constructor() {
    super();

    this.value = Easing.Defaults.value;
  }

  protected override valuesEqual(
    a: EasingJSON,
    b: EasingJSON
  ): boolean {
    return sameEasing(a, b);
  }

  protected renderValue(): TemplateResult {
    const json = this.concreteValue;
    const description = json === undefined ? MIXED_PLACEHOLDER : describeEasing(json);

    return html`
      <button
        class="trigger"
        type="button"
        popovertarget="editor"
        title=${description}
        aria-label=${`Edit easing: ${description}`}
        aria-haspopup="dialog"
        aria-expanded=${this.#popup.open}
        ?disabled=${this.disabled}
      >
        ${json === undefined ? nothing : this.#renderThumbnail(json)}
        <span class="name">${description}</span>
        <jolly-icon class="chevron" name="chevron"></jolly-icon>
      </button>
      ${this.#renderPopover(json)}
    `;
  }

  #renderThumbnail(
    json: EasingJSON
  ): TemplateResult {
    const easing = EasingCurve.from(json);
    const graph = EasingGraph.fit(easing, kThumbnailFrame, {
      padding: kThumbnailPadding
    });

    return html`
      <svg
        class="thumbnail"
        viewBox="0 0 ${kThumbnailFrame.width} ${kThumbnailFrame.height}"
        aria-hidden="true"
      ><path d=${graph.path(easing)}></path></svg>
    `;
  }

  #renderPopover(
    json: EasingJSON | undefined
  ): TemplateResult {
    return html`
      <div
        class="popover overlay-motion"
        id="editor"
        popover
        @beforetoggle=${this.#popup.onBeforeToggle}
        @toggle=${this.#popup.onToggle}
      >
        <jolly-easing-editor
          class="editor"
          tabindex="-1"
          .value=${json ?? Easing.Defaults.value}
          ?readonly=${!this.editable}
          @jolly-input=${this.#onEditorInput}
          @jolly-change=${this.#onEditorChange}
        ></jolly-easing-editor>
      </div>
    `;
  }

  #revert(): void {
    const opening = this.#valueAtOpen;
    const current = this.concreteValue;
    if (opening === null || !this.editable) {
      return;
    }

    if (current === undefined || !this.valuesEqual(opening, current)) {
      this.emitChange(opening);
    }
  }

  #onEditorInput(
    event: Event
  ): void {
    const next = this.#readEditor(event);
    if (next !== null) {
      this.emitInput(next);
    }
  }

  #onEditorChange(
    event: Event
  ): void {
    const next = this.#readEditor(event);
    if (next !== null) {
      this.emitChange(next);
    }
  }

  #readEditor(
    event: Event
  ): EasingJSON | null {
    event.stopPropagation();

    const detail = readDetail<JollyChangeDetail<EasingJSON>>(event);
    if (detail === null || !this.editable) {
      return null;
    }

    return detail.value;
  }
}

function easingHasChanged(
  next: FieldValue<EasingJSON>,
  previous: FieldValue<EasingJSON> | undefined
): boolean {
  if (previous === undefined || isMixed(next) || isMixed(previous)) {
    return next !== previous;
  }

  return !sameEasing(next, previous);
}

function sameEasing(
  a: EasingJSON,
  b: EasingJSON
): boolean {
  return EasingCurve.from(a).equals(EasingCurve.from(b));
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-easing": Easing;
  }
}
