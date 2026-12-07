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
import { DEFAULT_SNAPSHOT_POLICY } from "@jolly-pixel/asset-server/client";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/separator";
import type { SnapshotSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";
import {
  SNAPSHOT_FIELDS,
  type NumberSetting
} from "./projectFields.ts";

// CONSTANTS
const kSnapshotLabel = "Snapshots";

@customElement("studio-project-snapshot")
export class ProjectSnapshot extends LitElement {
  static override styles = [settingsStyles];

  @property({ attribute: false })
  declare value: SnapshotSection | null;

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
      <section aria-label=${kSnapshotLabel}>
        <jolly-separator
          label=${kSnapshotLabel}
          description="When the server writes edited assets to disk."
        ></jolly-separator>
        ${SNAPSHOT_FIELDS.map((field) => this.#field(value, field))}
      </section>
    `;
  }

  #field(
    value: SnapshotSection,
    field: NumberSetting<keyof SnapshotSection, number>
  ): TemplateResult {
    const { key } = field;

    return html`
      <jolly-number
        data-field=${`snapshot-${key}`}
        label=${field.label}
        description=${field.caption(value[key])}
        description-display="caption"
        unit="ms"
        .min=${0}
        .step=${100}
        .value=${value[key]}
        .default=${DEFAULT_SNAPSHOT_POLICY[key]}
        ?disabled=${this.disabled}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<number>>) => {
          this.dispatchEvent(new SettingsEditEvent("snapshot", {
            ...value,
            [key]: event.detail.value
          }));
        }}
      ></jolly-number>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-snapshot": ProjectSnapshot;
  }
}
