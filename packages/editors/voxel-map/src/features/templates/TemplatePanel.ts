// Import Third-party Dependencies
import {
  LitElement,
  html,
  css,
  nothing
} from "lit";
import {
  customElement,
  property,
  state
} from "lit/decorators.js";
import type {
  VoxelTemplate,
  VoxelWorld
} from "@jolly-pixel/voxel.renderer";
import { FieldBinding } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/vector3";

// Import Internal Dependencies
import type { EditorMapSignals } from "../../map/EditorMap.ts";
import type { MapTemplates } from "./MapTemplates.ts";
import type { ActivePlacement } from "../placement/ActivePlacement.ts";
import type { MapPlacement } from "../placement/MapPlacement.ts";
import { PositionSource } from "../../shared/PositionSource.ts";
import "./templateIcons.ts";

@customElement("template-panel")
export class TemplatePanel extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-row-gap, 4px);
      padding-block: var(--jolly-space-1, 4px);
      padding-inline: var(--jolly-space-1, 4px) 0;
    }
  `;

  @property({ attribute: false })
  declare world: VoxelWorld;

  @property({ attribute: false })
  declare templates: MapTemplates;

  @property({ attribute: false })
  declare placement: MapPlacement;

  @property({ attribute: false })
  declare editorMap: EditorMapSignals;

  @state()
  private declare _template: VoxelTemplate | null;

  @state()
  private declare _placement: ActivePlacement | null;

  #subscriptions: Array<() => void> = [];

  #position = new FieldBinding(this, new PositionSource({
    position: () => this._placement?.placement.position ?? null,
    move: (position) => this.placement.move(position)
  }));

  constructor() {
    super();
    this._template = null;
    this._placement = null;
  }

  override connectedCallback() {
    super.connectedCallback();

    this.#subscriptions.push(
      this.templates.store.subscribe("selectionChange", this.#syncTemplate),
      this.placement.subscribe("change", this.#syncPlacement),
      this.editorMap.subscribe("templatesChanged", this.#syncTemplate)
    );
    this.#syncTemplate();
    this.#syncPlacement(this.placement.current);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    for (const unsubscribe of this.#subscriptions.splice(0)) {
      unsubscribe();
    }
  }

  override render() {
    return html`
      ${this.#renderPlacement()}
      ${this.#renderTemplate()}
    `;
  }

  #renderPlacement() {
    const placement = this._placement;
    if (placement?.kind !== "template") {
      return nothing;
    }

    return html`
      <jolly-separator
        label=${`Placing ${placement.name}`}
      ></jolly-separator>

      <jolly-vector3
        label="Pivot"
        step="1"
        .value=${this.#position.value}
        @jolly-input=${this.#position.input}
        @jolly-change=${this.#position.commit}
      ></jolly-vector3>
    `;
  }

  #renderTemplate() {
    const template = this._template;
    if (template === null) {
      return nothing;
    }

    return html`
      <jolly-separator label=${template.name}></jolly-separator>

      <jolly-vector3
        label="Size"
        disabled
        .value=${{ ...template.size }}
      ></jolly-vector3>
    `;
  }

  readonly #syncTemplate = (): void => {
    const templateId = this.templates.store.selected;
    const template = templateId === null ?
      undefined :
      this.world.templates.get(templateId);
    this._template = template ?? null;
  };

  readonly #syncPlacement = (
    placement: ActivePlacement | null
  ): void => {
    this._placement = placement;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "template-panel": TemplatePanel;
  }
}
