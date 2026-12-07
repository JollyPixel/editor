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
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/separator";
import {
  DEFAULT_AUDIT_SECTION,
  type AuditSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";
import {
  RETENTION_FIELDS,
  type NumberSetting
} from "./projectFields.ts";

// CONSTANTS
const kRetentionLabel = "Audit retention";
const kKeepForever = 0;

@customElement("studio-project-audit-retention")
export class ProjectAuditRetention extends LitElement {
  static override styles = [settingsStyles];

  @property({ attribute: false })
  declare value: AuditSection | null;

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
      <section aria-label=${kRetentionLabel}>
        <jolly-separator label=${kRetentionLabel}></jolly-separator>
        ${RETENTION_FIELDS.map((field) => this.#field(value, field))}
      </section>
    `;
  }

  #field(
    value: AuditSection,
    field: NumberSetting<keyof AuditSection, number | null>
  ): TemplateResult {
    const { key } = field;

    return html`
      <jolly-number
        data-field=${`audit-${key}`}
        label=${field.label}
        description=${field.caption(value[key])}
        description-display="caption"
        unit="days"
        .min=${kKeepForever}
        .step=${1}
        .value=${value[key] ?? kKeepForever}
        .default=${DEFAULT_AUDIT_SECTION[key] ?? kKeepForever}
        ?disabled=${this.disabled}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<number>>) => {
          const days = Math.round(event.detail.value);
          this.dispatchEvent(new SettingsEditEvent("audit", {
            ...value,
            [key]: days > kKeepForever ? days : null
          }));
        }}
      ></jolly-number>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-audit-retention": ProjectAuditRetention;
  }
}
