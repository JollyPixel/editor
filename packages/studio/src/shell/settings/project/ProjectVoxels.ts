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
import { REGION_LAYOUT_OPTIONS } from "@jolly-pixel/asset.voxel-map";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/separator";
import type { VoxelsSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";

@customElement("studio-project-voxels")
export class ProjectVoxels extends LitElement {
  static override styles = [settingsStyles];

  @property({ attribute: false })
  declare value: VoxelsSection | null;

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
      <section aria-label="Voxel maps">
        <jolly-separator label="Voxel maps"></jolly-separator>
        <jolly-select
          data-field="voxel-regions"
          label="Rendering regions"
          description="Group chunks to draw them together. Center Y to combine floors across the grid."
          description-display="caption"
          ?disabled=${this.disabled}
          .options=${REGION_LAYOUT_OPTIONS}
          .value=${value.regions}
          @jolly-change=${(
            event: CustomEvent<JollyChangeDetail<VoxelsSection["regions"]>>
          ) => {
            this.dispatchEvent(new SettingsEditEvent("voxels", {
              regions: event.detail.value
            }));
          }}
        ></jolly-select>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-voxels": ProjectVoxels;
  }
}
