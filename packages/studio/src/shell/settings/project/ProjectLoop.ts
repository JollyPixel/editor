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
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/separator";
import {
  DEFAULT_LOOP,
  MAX_FIXED_FPS,
  type FrameRateMode,
  type LoopSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";
import {
  FRAME_RATE_OPTIONS,
  optionCaption,
  smoothPacingCaption,
  stepCaption
} from "./projectFields.ts";

// CONSTANTS
const kLoopLabel = "Game loop";

@customElement("studio-project-loop")
export class ProjectLoop extends LitElement {
  static override styles = [settingsStyles];

  @property({ attribute: false })
  declare value: LoopSection | null;

  @property({ type: Boolean })
  declare disabled: boolean;

  constructor() {
    super();
    this.value = null;
    this.disabled = false;
  }

  override render(): TemplateResult | typeof nothing {
    const { value } = this;
    if (value === null) {
      return nothing;
    }

    return html`
      <section aria-label=${kLoopLabel}>
        <jolly-separator label=${kLoopLabel}></jolly-separator>
        <jolly-number
          data-field="loop-fixed-fps"
          label="Simulation rate"
          description=${stepCaption(value.fixedFps)}
          description-display="caption"
          unit="/ s"
          .min=${1}
          .max=${MAX_FIXED_FPS}
          .step=${1}
          .value=${value.fixedFps}
          .default=${DEFAULT_LOOP.fixedFps}
          ?disabled=${this.disabled}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<number>>) => {
            this.#edit({
              ...value,
              fixedFps: Math.round(event.detail.value)
            });
          }}
        ></jolly-number>
        <jolly-select
          data-field="loop-frame-rate"
          label="Frame rate"
          description=${optionCaption(FRAME_RATE_OPTIONS, value.frameRate)}
          description-display="caption"
          ?disabled=${this.disabled}
          .options=${FRAME_RATE_OPTIONS}
          .value=${value.frameRate}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<FrameRateMode>>) => {
            this.#edit({
              ...value,
              frameRate: event.detail.value
            });
          }}
        ></jolly-select>
        ${value.frameRate === "capped" ? html`
          <jolly-number
            data-field="loop-max-fps"
            label="Max FPS"
            unit="fps"
            .min=${1}
            .step=${1}
            .value=${value.maxFps}
            .default=${DEFAULT_LOOP.maxFps}
            ?disabled=${this.disabled}
            @jolly-change=${(event: CustomEvent<JollyChangeDetail<number>>) => {
              this.#edit({
                ...value,
                maxFps: Math.round(event.detail.value)
              });
            }}
          ></jolly-number>
        ` : nothing}
        <jolly-checkbox
          data-field="loop-smooth-pacing"
          label="Smooth pacing"
          description=${smoothPacingCaption(value.smoothPacing)}
          description-display="caption"
          ?disabled=${this.disabled}
          .value=${value.smoothPacing}
          .default=${DEFAULT_LOOP.smoothPacing}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<boolean>>) => {
            this.#edit({
              ...value,
              smoothPacing: event.detail.value
            });
          }}
        ></jolly-checkbox>
      </section>
    `;
  }

  #edit(
    loop: LoopSection
  ): void {
    this.dispatchEvent(new SettingsEditEvent("loop", loop));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-loop": ProjectLoop;
  }
}
