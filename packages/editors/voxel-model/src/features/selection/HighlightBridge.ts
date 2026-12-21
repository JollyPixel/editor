// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import {
  MeshHighlight,
  PeerHighlights,
  createListedColorAllocator,
  type HighlightIndicatorRole
} from "@jolly-pixel/three";
import type { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { ModelBlock, ModelBlocks } from "../../scene/blocks/index.ts";
import { SELECTION_HIGHLIGHT_COLOR } from "../../scene/blocks/ModelBlock.ts";
import { RenderOrder } from "../../scene/renderOrder.ts";
import type {
  BlockSelectionStore,
  PresenceStore
} from "../../state/index.ts";

// CONSTANTS
const kSilhouetteTechnique = "silhouette";
const kOutlineThickness = 0.05;
const kSelectionOpacity = 0.5;
const kHoverOpacity = 0.2;
const kOccludedOpacityScale = 0.25;

export interface HighlightBridgeOptions {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  presence: PresenceStore;
}

export class HighlightBridge {
  #meshHighlight: MeshHighlight;
  #blocks: ModelBlocks;
  #selection: BlockSelectionStore;
  #presence: PresenceStore;
  #selectedBlock: ModelBlock | null = null;
  #subscriptions: Array<() => void>;

  #onBlockAdded = (
    block: ModelBlock
  ): void => {
    this.#meshHighlight.register(block.uuid, block.mesh, { technique: kSilhouetteTechnique });
  };

  #onBlockRemoved = (
    uuid: string
  ): void => {
    this.#meshHighlight.unregister(uuid);
  };

  #onSelect = (
    uuid: string | null
  ): void => {
    this.#showGhost(uuid);
    this.#meshHighlight.select(uuid);
  };

  #onHover = (
    uuid: string | null
  ): void => {
    this.#meshHighlight.hover(uuid);
  };

  #onEmphasize = (
    uuids: readonly string[]
  ): void => {
    this.#meshHighlight.emphasize(uuids);
  };

  constructor(
    options: HighlightBridgeOptions
  ) {
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#presence = options.presence;

    this.#meshHighlight = new MeshHighlight({
      renderer: options.renderer,
      scene: options.scene,
      camera: options.camera,
      mode: "outline",
      renderScene: false,
      chips: true,
      appearance: {
        xray: true,
        xrayDepthWrite: true,
        renderOrder: RenderOrder.outline,
        selected: { color: SELECTION_HIGHLIGHT_COLOR, opacity: kSelectionOpacity },
        hovered: { color: SELECTION_HIGHLIGHT_COLOR, opacity: kHoverOpacity },
        outline: { linewidth: kOutlineThickness },
        occludedOpacityScale: kOccludedOpacityScale
      },
      peers: new PeerHighlights({
        colorAllocator: createListedColorAllocator(() => this.#presence.peers)
      })
    });

    for (const block of this.#blocks.values()) {
      this.#onBlockAdded(block);
    }
    this.#onSelect(this.#selection.selected);
    this.#onHover(this.#selection.hovered);
    this.#onEmphasize(this.#selection.emphasized);
    this.#markPeers("selection", this.#presence.blockSelections);
    this.#markPeers("hover", this.#presence.blockHovers);

    this.#subscriptions = [
      this.#blocks.subscribe("blockAdded", this.#onBlockAdded),
      this.#blocks.subscribe("blockRemoved", this.#onBlockRemoved),
      this.#selection.subscribe("select", this.#onSelect),
      this.#selection.subscribe("hover", this.#onHover),
      this.#selection.subscribe("emphasize", this.#onEmphasize),
      this.#presence.subscribe(
        "blockSelectionsChange",
        (marks) => this.#markPeers("selection", marks)
      ),
      this.#presence.subscribe(
        "blockHoversChange",
        (marks) => this.#markPeers("hover", marks)
      )
    ];
  }

  get shown(): boolean {
    return this.#meshHighlight.visible;
  }

  set shown(
    shown: boolean
  ) {
    this.#meshHighlight.visible = shown;
    this.#showGhost(this.#selection.selected);
  }

  readonly update = (): void => {
    this.#meshHighlight.update();
    this.#meshHighlight.render();
  };

  dispose(): void {
    for (const unsubscribe of this.#subscriptions) {
      unsubscribe();
    }
    this.#meshHighlight.dispose();
  }

  #showGhost(
    uuid: string | null
  ): void {
    this.#selectedBlock?.hideSelectionGhost();
    this.#selectedBlock = uuid === null || !this.shown ?
      null :
      this.#blocks.get(uuid) ?? null;
    this.#selectedBlock?.showSelectionGhost();
  }

  #markPeers(
    role: HighlightIndicatorRole,
    marks: PeerMarks<string>
  ): void {
    this.#meshHighlight.peers.replace(
      role,
      Array.from(marks, ([peer, uuid]) => [peer.clientId, uuid] as const)
    );
  }
}
