// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  SharedResources,
  type ResourceLease
} from "../../../rendering/resources/SharedResources.ts";

export class FieldTextures {
  readonly #textures = new SharedResources<THREE.DataTexture, Systems.ScalarField>();

  lease(
    field: Systems.ScalarField
  ): ResourceLease<THREE.DataTexture> {
    return this.#textures.lease(field, () => {
      const texture = new THREE.DataTexture(
        field.data,
        field.width,
        field.height,
        THREE.RedFormat
      );
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;

      return texture;
    });
  }
}
