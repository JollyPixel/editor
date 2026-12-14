// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import {
  MeshHighlight,
  ObjectOverlayRenderer,
  PeerHighlights,
  createListedColorAllocator
} from "@jolly-pixel/three";
import { PeerMarkSync, PeerMarks } from "@jolly-pixel/ui";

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
  #peerSelections: PeerMarkSync<string>;
  #peerHovers: PeerMarkSync<string>;
  #subscriptions: Array<() => void>;
  #shown = true;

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
    const shown = this.#shown ? uuid : null;
    this.#selectedBlock?.hideSelectionGhost();
    this.#selectedBlock = shown === null ? null : this.#blocks.get(shown) ?? null;
    this.#selectedBlock?.showSelectionGhost();
    this.#meshHighlight.select(shown);
  };

  #onHover = (
    uuid: string | null
  ): void => {
    this.#meshHighlight.hover(this.#shown ? uuid : null);
  };

  #onEmphasize = (
    uuids: readonly string[]
  ): void => {
    this.#meshHighlight.emphasize(
      uuids.filter((uuid) => this.#shown && this.#blocks.get(uuid) !== undefined)
    );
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
      rendererFactory: ({ camera, overlayRegistry }) => new ObjectOverlayRenderer({
        registry: overlayRegistry,
        camera
      }),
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

    const { peers } = this.#meshHighlight;
    this.#peerSelections = new PeerMarkSync({
      hold: (peer, uuid) => peers.select(peer.clientId, uuid),
      release: (clientId) => peers.select(clientId, null)
    });
    this.#peerHovers = new PeerMarkSync({
      hold: (peer, uuid) => peers.hover(peer.clientId, uuid),
      release: (clientId) => peers.hover(clientId, null)
    });

    for (const block of this.#blocks.values()) {
      this.#onBlockAdded(block);
    }
    this.#show();

    this.#subscriptions = [
      this.#blocks.subscribe("blockAdded", this.#onBlockAdded),
      this.#blocks.subscribe("blockRemoved", this.#onBlockRemoved),
      this.#selection.subscribe("select", this.#onSelect),
      this.#selection.subscribe("hover", this.#onHover),
      this.#selection.subscribe("emphasize", this.#onEmphasize),
      this.#presence.subscribe(
        "blockSelectionsChange",
        (marks) => this.#peerSelections.apply(this.#peerMarks(marks))
      ),
      this.#presence.subscribe(
        "blockHoversChange",
        (marks) => this.#peerHovers.apply(this.#peerMarks(marks))
      )
    ];
  }

  get shown(): boolean {
    return this.#shown;
  }

  set shown(
    shown: boolean
  ) {
    if (this.#shown !== shown) {
      this.#shown = shown;
      this.#show();
    }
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

  #show(): void {
    this.#onSelect(this.#selection.selected);
    this.#onHover(this.#selection.hovered);
    this.#onEmphasize(this.#selection.emphasized);
    this.#peerSelections.apply(this.#peerMarks(this.#presence.blockSelections));
    this.#peerHovers.apply(this.#peerMarks(this.#presence.blockHovers));
  }

  #peerMarks(
    marks: PeerMarks<string>
  ): PeerMarks<string> {
    return this.#shown ? marks : new PeerMarks();
  }
}
