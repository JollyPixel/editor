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
import { keyed } from "lit/directives/keyed.js";
import {
  isVoxelObjectLayerCommand,
  type VoxelWorld,
  type VoxelObjectJSON,
  type VoxelLayerCommand
} from "@jolly-pixel/voxel.renderer";
import {
  FieldBinding,
  type JollyChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/color";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/vector2";
import "@jolly-pixel/ui/elements/vector3";

// Import Internal Dependencies
import type { EditorMap } from "../../../map/EditorMap.ts";
import {
  objectColorSource,
  objectSizeSource,
  type ObjectPort
} from "./objectSources.ts";
import { PositionSource } from "../../../shared/PositionSource.ts";
import { MapObject } from "./MapObject.ts";
import type { PropertiesChangeDetail } from "../../../shared/properties/CustomPropertiesEditor.ts";
import "../../../shared/properties/CustomPropertiesEditor.ts";

@customElement("object-panel")
export class ObjectPanel extends LitElement {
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
  @property({ type: String })
  declare layerName: string | null;
  @property({ type: String })
  declare objectId: string | null;
  @property({ attribute: false })
  declare editorMap: EditorMap;
  @property({ type: Boolean })
  declare writable: boolean;

  @state()
  private declare _object: VoxelObjectJSON | null;

  #subscriptions: Array<() => void> = [];

  #port: ObjectPort = {
    object: () => this._object,
    patch: (patch) => this.#patch(patch)
  };

  #color = new FieldBinding(this, objectColorSource(this.#port));
  #position = new FieldBinding(this, new PositionSource({
    position: () => this._object,
    move: ({ x, y, z }) => this.#patch({ x, y, z })
  }));
  #size = new FieldBinding(this, objectSizeSource(this.#port));

  constructor() {
    super();
    this.layerName = null;
    this.objectId = null;
    this.writable = true;
    this._object = null;
  }

  readonly #onLayerUpdated = (evt: VoxelLayerCommand) => {
    if (evt.action === "object-moved") {
      if (
        evt.metadata.fromLayerName === this.layerName ||
        evt.metadata.toLayerName === this.layerName
      ) {
        this.#syncFromStore();
      }

      return;
    }

    if (
      !isVoxelObjectLayerCommand(evt) ||
      evt.layerName !== this.layerName ||
      (
        evt.action !== "object-updated" &&
        evt.action !== "object-added" &&
        evt.action !== "object-removed"
      )
    ) {
      return;
    }
    this.#syncFromStore();
  };

  override connectedCallback() {
    super.connectedCallback();
    this.#subscriptions.push(
      this.editorMap.subscribe("layerUpdated", this.#onLayerUpdated)
    );
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    for (const unsubscribe of this.#subscriptions.splice(0)) {
      unsubscribe();
    }
  }

  override willUpdate(
    changed: Map<string, unknown>
  ) {
    if (
      changed.has("layerName") ||
      changed.has("objectId") ||
      changed.has("world")
    ) {
      this.#syncFromStore();
    }
  }

  #syncFromStore(): void {
    if (!this.layerName || !this.objectId) {
      this._object = null;

      return;
    }

    const object = this.world.objectLayers.findObject(
      this.layerName,
      this.objectId
    ) ?? null;
    this._object = object === null ? null : { ...object };
  }

  override render() {
    const object = this._object;
    if (object === null) {
      return nothing;
    }

    const locked = !this.writable || (object.locked ?? false);

    return html`
      <jolly-separator label=${object.name}></jolly-separator>

      <jolly-color
        label="Color"
        ?disabled=${!this.writable}
        .value=${this.#color.value}
        .default=${new MapObject(object).derivedColor}
        @jolly-input=${this.#color.input}
        @jolly-change=${this.#color.commit}
      ></jolly-color>

      <jolly-vector3
        label="Position"
        step="1"
        ?disabled=${locked}
        .value=${this.#position.value}
        @jolly-input=${this.#position.input}
        @jolly-change=${this.#position.commit}
      ></jolly-vector3>

      <jolly-vector2
        label="Size"
        axes="xz"
        step="1"
        min="1"
        ?disabled=${locked}
        .value=${this.#size.value}
        @jolly-input=${this.#size.input}
        @jolly-change=${this.#size.commit}
      ></jolly-vector2>

      <jolly-checkbox
        align="end"
        label="Anchor"
        description="Lets a scene attach actors to the object"
        description-display="tooltip"
        ?disabled=${!this.writable}
        .value=${object.anchor ?? false}
        @jolly-change=${this.#onAnchorChange}
      ></jolly-checkbox>

      ${keyed(object.id, html`
        <custom-properties-editor
          .properties=${object.properties ?? {}}
          .disabled=${!this.writable}
          @properties-change=${this.#onPropertiesChange}
        ></custom-properties-editor>
      `)}
    `;
  }

  #onAnchorChange(
    event: CustomEvent<JollyChangeDetail<boolean>>
  ): void {
    this.#patch({ anchor: event.detail.value });
  }

  #onPropertiesChange(
    event: CustomEvent<PropertiesChangeDetail>
  ): void {
    this.#patch({ properties: event.detail.properties });
  }

  #patch(
    patch: Partial<VoxelObjectJSON>
  ): void {
    const {
      world,
      layerName,
      objectId
    } = this;
    if (!world || !layerName || !objectId) {
      return;
    }
    world.objectLayers.updateObject(layerName, objectId, patch);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "object-panel": ObjectPanel;
  }
}
