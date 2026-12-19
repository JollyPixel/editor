// Import Third-party Dependencies
import {
  UVRegion,
  type PixelDocument,
  type UVMapListener,
  type Vec2
} from "@jolly-pixel/pixel-draw.renderer";
import {
  PixelCanvasTexture,
  UVGeometryBinding
} from "@jolly-pixel/asset.pixel-art/runtime";
import {
  removedModelNodes,
  type BlockNodeJSON,
  type ModelChange,
  type ModelDocument
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { BlockSelectionStore } from "../../state/index.ts";
import type {
  ModelBlock,
  ModelBlocks
} from "../../scene/blocks/index.ts";
import { SELECTION_HIGHLIGHT_COLOR } from "../../scene/blocks/ModelBlock.ts";
import {
  blockRegionId,
  blockUuidFromRegion
} from "./blockRegionId.ts";
import type { ModelAccessSource } from "../../access/ModelAccess.ts";

// CONSTANTS
const kBlockUvColor = `#${SELECTION_HIGHLIGHT_COLOR.toString(16).padStart(6, "0")}`;

export interface BlockTexturesOptions {
  pixels: PixelDocument;
  document: ModelDocument;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  access: ModelAccessSource;
  requestFrame?: () => void;
}

export class BlockTextures {
  #pixels: PixelDocument;
  #document: ModelDocument;
  #blocks: ModelBlocks;
  #selection: BlockSelectionStore;
  #access: ModelAccessSource;
  #requestFrame: () => void;
  #texture: PixelCanvasTexture;
  #bindings = new Map<string, UVGeometryBinding>();
  #restoring = false;
  #releaseBlockRegions: () => void;
  #subscriptions: Array<() => void>;

  #onChange = (
    change: ModelChange
  ): void => {
    const { command } = change;
    switch (command.action) {
      case "node-added":
        if (command.node.kind === "block") {
          this.#project(command.node);
        }
        break;
      case "node-removed":
        this.#restore(() => {
          for (const node of removedModelNodes(change)) {
            if (node.kind === "block") {
              this.#pixels.uv.delete(blockRegionId(node.id));
            }
          }
        });
        break;
      case "node-transformed":
        if (command.uv !== undefined) {
          this.#projectBlock(command.id);
        }
        break;
      case "node-renamed":
      case "node-uv-changed":
      case "node-shape-changed":
        this.#projectBlock(command.id);
        break;
      default:
        break;
    }
    this.#syncLocks();
  };

  #onGeometryReplaced = (
    uuid: string
  ): void => {
    this.#bindByUuid(uuid);
  };

  #rebuild = (): void => {
    this.#restore(() => {
      for (const region of [...this.#pixels.uv.regions]) {
        const uuid = blockUuidFromRegion(region.id);
        if (uuid !== null && !this.#document.tree.nodes.has(uuid)) {
          this.#pixels.uv.delete(region.id);
        }
      }
      for (const block of this.#document.tree.nodes.blocks()) {
        this.#pixels.uv.restore(createBlockRegion(block));
      }
    });
    for (const block of this.#blocks.values()) {
      this.#bind(block);
    }
    this.#syncLocks();
    this.#syncHidden();
  };

  #onResized = (
    event: { size: Vec2; }
  ): void => {
    for (const binding of this.#bindings.values()) {
      binding.resizeTexture(event.size);
    }
  };

  #onRegionCreated: UVMapListener<"region-created"> = ({ region }) => {
    const uuid = blockUuidFromRegion(region.id);
    if (!this.#restoring && uuid !== null) {
      this.#bindByUuid(uuid);
    }
  };

  #onRegionDeleted: UVMapListener<"region-deleted"> = ({ region }) => {
    const uuid = blockUuidFromRegion(region.id);
    if (uuid !== null) {
      this.#bindings.delete(uuid);
    }
  };

  #onRegionEdited = (
    event: { region: UVRegion; }
  ): void => {
    const uuid = blockUuidFromRegion(event.region.id);
    if (uuid === null) {
      return;
    }

    this.#bindings.get(uuid)?.bindRegion(event.region);
    if (this.#restoring) {
      return;
    }
    if (this.#access.current.has("uv")) {
      this.#document.updateUv(uuid, event.region.toLayout());

      return;
    }

    const block = this.#document.tree.nodes.block(uuid);
    if (block !== undefined) {
      this.#project(block);
    }
  };

  #onRegionDragging: UVMapListener<"region-dragging"> = ({ region }) => {
    this.#findBinding(region)?.preview(region);
  };

  #onRegionSelected: UVMapListener<"selection-changed"> = ({ selectedRegionId }) => {
    const uuid = selectedRegionId === null
      ? null
      : blockUuidFromRegion(selectedRegionId);
    const next = uuid === null ? null : this.#blocks.get(uuid)?.uuid ?? null;

    if (this.#selection.selected !== next) {
      this.#selection.select(next);
    }
  };

  #syncLocks = (): void => {
    this.#pixels.uv.lockedIds = Array.from(this.#document.tree.nodes.lockedBlockIds(), blockRegionId);
  };

  #syncHidden = (): void => {
    this.#pixels.uv.hiddenIds = Array.from(this.#blocks.hiddenUuids(), blockRegionId);
  };

  #onBlockSelected = (
    uuid: string | null
  ): void => {
    const regionId = uuid === null ? null : blockRegionId(uuid);
    if (this.#pixels.uv.selectedRegionId !== regionId) {
      this.#pixels.uv.select(regionId);
    }
  };

  constructor(
    options: BlockTexturesOptions
  ) {
    const pixels = options.pixels;
    this.#pixels = pixels;
    this.#document = options.document;
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#access = options.access;
    this.#requestFrame = options.requestFrame ?? (() => undefined);
    this.#texture = new PixelCanvasTexture({
      document: pixels,
      get textureSize() {
        return pixels.size();
      },
      textureCanvas: () => pixels.buffer.canvas()
    });
    this.#blocks.texture = this.#texture.texture;
    this.#releaseBlockRegions = pixels.disownUvRegions(
      (id) => blockUuidFromRegion(id) !== null
    );

    const { uv } = pixels;
    this.#subscriptions = [
      this.#texture.subscribe("resized", this.#onResized),
      uv.subscribe("region-created", this.#onRegionCreated),
      uv.subscribe("region-deleted", this.#onRegionDeleted),
      uv.subscribe("region-moved", this.#onRegionEdited),
      uv.subscribe("region-reoriented", this.#onRegionEdited),
      uv.subscribe("region-state-changed", this.#onRegionEdited),
      uv.subscribe("region-dragging", this.#onRegionDragging),
      uv.subscribe("selection-changed", this.#onRegionSelected),
      this.#document.subscribe("change", this.#onChange),
      this.#document.subscribe("reset", this.#rebuild),
      this.#selection.subscribe("select", this.#onBlockSelected),
      this.#blocks.subscribe("geometryReplaced", this.#onGeometryReplaced),
      this.#blocks.subscribe("blockVisibilityChanged", this.#syncHidden),
      this.#blocks.subscribe("blockRemoved", this.#syncHidden)
    ];

    this.#rebuild();
  }

  previewPeerDrag(
    region: UVRegion
  ): void {
    const binding = this.#findBinding(region);
    if (binding) {
      binding.preview(region);
      this.#requestFrame();
    }
  }

  dispose(): void {
    this.#bindings.clear();
    for (const unsubscribe of this.#subscriptions) {
      unsubscribe();
    }
    this.#releaseBlockRegions();
    this.#pixels.uv.lockedIds = [];
    this.#pixels.uv.hiddenIds = [];
    this.#blocks.texture = null;
    this.#texture.dispose();
  }

  #restore(
    fn: () => void
  ): void {
    this.#restoring = true;
    try {
      fn();
    }
    finally {
      this.#restoring = false;
    }
  }

  #projectBlock(
    id: string
  ): void {
    const block = this.#document.tree.nodes.block(id);
    if (block) {
      this.#project(block);
    }
  }

  #project(
    block: BlockNodeJSON
  ): void {
    this.#restore(() => this.#pixels.uv.restore(createBlockRegion(block)));
    if (!this.#bindings.has(block.id)) {
      this.#bindByUuid(block.id);
    }
  }

  #findBinding(
    region: UVRegion
  ): UVGeometryBinding | undefined {
    const uuid = blockUuidFromRegion(region.id);

    return uuid === null ? undefined : this.#bindings.get(uuid);
  }

  #bindByUuid(
    uuid: string
  ): void {
    const block = this.#blocks.get(uuid);
    if (block) {
      this.#bind(block);
    }
  }

  #bind(
    block: ModelBlock
  ): void {
    const region = this.#pixels.uv.get(
      blockRegionId(block.uuid)
    );
    if (!region) {
      return;
    }

    block.restoreBaseUv();
    const binding = new UVGeometryBinding({
      geometry: block.mesh.geometry,
      region,
      textureSize: this.#pixels.size(),
      faceRanges: block.faces
    });
    this.#bindings.set(block.uuid, binding);
  }
}

function createBlockRegion(
  block: BlockNodeJSON
): UVRegion {
  return UVRegion.fromLayout(block.uv, {
    id: blockRegionId(block.id),
    name: block.name,
    color: kBlockUvColor
  });
}
