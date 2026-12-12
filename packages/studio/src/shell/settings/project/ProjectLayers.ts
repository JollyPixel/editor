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
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/show-more";
import "@jolly-pixel/ui/elements/text";
import { LayerGrid } from "@jolly-pixel/ui/elements/layer-grid";
import { COLLISION_GROUP_COUNT } from "@jolly-pixel/physics";
import type { LayersSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";
import { renameLayer } from "./projectFields.ts";

type LayerSet = keyof LayersSection;

interface LayerSetView {
  set: LayerSet;
  label: string;
  description: string;
  count: number;
}

// CONSTANTS
const kShownRows = 5;
const kSets: readonly LayerSetView[] = [
  {
    set: "render",
    label: "Render layers",
    description: "Names shown on the layer grids of actors and camera culling masks",
    count: LayerGrid.Defaults.count
  },
  {
    set: "collision",
    label: "Collision layers",
    description: "Names shown on the collision layer and mask grids of colliders",
    count: COLLISION_GROUP_COUNT
  }
];

@customElement("studio-project-layers")
export class ProjectLayers extends LitElement {
  static override styles = [settingsStyles];

  @property({ attribute: false })
  declare value: LayersSection | null;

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

    return html`${kSets.map((view) => this.#renderSet(value, view))}`;
  }

  #renderSet(
    value: LayersSection,
    view: LayerSetView
  ): TemplateResult {
    const names = value[view.set];

    return html`
      <section aria-label=${view.label}>
        <jolly-separator
          label=${view.label}
          title=${view.description}
        ></jolly-separator>
        <jolly-show-more
          limit=${kShownRows}
          storage-key=${`studio:settings:layers:${view.set}`}
        >
          ${Array.from({ length: view.count }, (_, layer) => html`
            <jolly-text
              data-field=${`${view.set}-layer-${layer}`}
              label=${String(layer + 1)}
              placeholder=${`Layer ${layer + 1}`}
              ?disabled=${this.disabled}
              .value=${names[layer] ?? ""}
              @jolly-change=${(event: CustomEvent<JollyChangeDetail<string>>) => {
                this.dispatchEvent(new SettingsEditEvent(
                  "layers",
                  renameLayer(value, view.set, layer, event.detail.value)
                ));
              }}
            ></jolly-text>
          `)}
        </jolly-show-more>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-layers": ProjectLayers;
  }
}
