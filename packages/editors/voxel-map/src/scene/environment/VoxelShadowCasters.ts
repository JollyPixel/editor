// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import type { VoxelView } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { unionLayerBounds } from "../camera/layerBounds.ts";
import type { ShadowCasters } from "./SceneEnvironment.ts";

export class VoxelShadowCasters implements ShadowCasters {
  readonly #view: VoxelView;

  constructor(
    view: VoxelView
  ) {
    this.#view = view;
  }

  get meshVersion(): number {
    return this.#view.meshVersion;
  }

  bounds(): THREE.Box3 | null {
    const { document, layerVisibility } = this.#view;

    return unionLayerBounds(
      document.world.layers(),
      (layer) => layerVisibility.isVisible(layer)
    );
  }
}
