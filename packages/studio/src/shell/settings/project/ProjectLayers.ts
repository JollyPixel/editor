// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  state
} from "lit/decorators.js";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/text";
import { LayerGrid } from "@jolly-pixel/ui/elements/layer-grid";
import {
  LayerNames,
  type LayerSet
} from "@jolly-pixel/editor.host";
import { COLLISION_GROUP_COUNT } from "@jolly-pixel/physics";
import type { LayersSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";
import { renameLayer } from "./projectFields.ts";

interface LayerSetView {
  label: string;
  description: string;
  count: number;
}

// CONSTANTS
const kViews: Readonly<Record<LayerSet, LayerSetView>> = {
  render: {
    label: "Render layers",
    description: "Names shown on the layer grids of actors and camera culling masks",
    count: LayerGrid.Defaults.count
  },
  collision: {
    label: "Collision layers",
    description: "Names shown on the collision layer and mask grids of colliders",
    count: COLLISION_GROUP_COUNT
  }
};

@customElement("studio-project-layers")
export class ProjectLayers extends LitElement {
  static override styles = [settingsStyles];

  @property({ type: String })
  declare set: LayerSet;

  @property({ attribute: false })
  declare value: LayersSection | null;

  @property({ type: Boolean })
  declare disabled: boolean;

  @state()
  declare private selected: number;

  constructor() {
    super();
    this.set = "render";
    this.value = null;
    this.disabled = false;
    this.selected = 0;
  }

  override render(): TemplateResult | typeof nothing {
    const { set, value, selected } = this;
    if (value === null) {
      return nothing;
    }
    const view = kViews[set];

    return html`
      <section aria-label=${view.label}>
        <jolly-separator
          label=${view.label}
          title=${view.description}
        ></jolly-separator>
        <jolly-layer-grid
          data-field=${`${set}-layers`}
          label="Layer"
          mode="index"
          count=${view.count}
          .names=${new LayerNames(value).names(set)}
          .value=${selected}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<number>>) => {
            this.selected = event.detail.value;
          }}
        ></jolly-layer-grid>
        <jolly-text
          data-field=${`${set}-layer-name`}
          label="Name"
          placeholder=${`Layer ${selected + 1}`}
          ?disabled=${this.disabled}
          .value=${value[set][selected] ?? ""}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<string>>) => {
            this.dispatchEvent(new SettingsEditEvent(
              "layers",
              renameLayer(value, set, selected, event.detail.value)
            ));
          }}
        ></jolly-text>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-layers": ProjectLayers;
  }
}
