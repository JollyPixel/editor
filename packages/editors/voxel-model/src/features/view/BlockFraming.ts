// Import Third-party Dependencies
import * as THREE from "three";
import type { OrbitFlyControls } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import type { ModelBlocks } from "../../scene/index.ts";
import type { BlockSelectionStore } from "../../state/index.ts";
import {
  lookDirection,
  type ViewAngle
} from "./viewAngles.ts";

export interface BlockFramingOptions {
  flyControls: Pick<OrbitFlyControls, "frame">;
  blocks: Pick<ModelBlocks, "bounds" | "values">;
  selection: Pick<BlockSelectionStore, "selected">;
}

// CONSTANTS
const kEmptyModelBounds = new THREE.Box3(
  new THREE.Vector3(-0.5, 0, -0.5),
  new THREE.Vector3(0.5, 1, 0.5)
);

export class BlockFraming {
  #flyControls: BlockFramingOptions["flyControls"];
  #blocks: BlockFramingOptions["blocks"];
  #selection: BlockFramingOptions["selection"];

  constructor(
    options: BlockFramingOptions
  ) {
    this.#flyControls = options.flyControls;
    this.#blocks = options.blocks;
    this.#selection = options.selection;
  }

  frame(
    uuids: Iterable<string>
  ): void {
    const bounds = this.#blocks.bounds(uuids);
    if (!bounds.isEmpty()) {
      this.#flyControls.frame(bounds);
    }
  }

  frameFocus(): void {
    this.#flyControls.frame(this.#focusBounds());
  }

  lookFrom(
    angle: ViewAngle
  ): void {
    this.#flyControls.frame(this.#focusBounds(), {
      forward: lookDirection(angle)
    });
  }

  #focusBounds(): THREE.Box3 {
    const { selected } = this.#selection;
    const bounds = this.#blocks.bounds(
      selected === null ?
        Array.from(this.#blocks.values(), (block) => block.uuid) :
        [selected]
    );

    return bounds.isEmpty() ? kEmptyModelBounds : bounds;
  }
}
