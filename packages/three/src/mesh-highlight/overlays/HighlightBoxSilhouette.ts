// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { geometryBounds } from "./geometryBounds.ts";
import {
  HighlightSilhouette,
  type HighlightSilhouetteOptions,
  type SilhouetteShape,
  type SilhouetteView
} from "./HighlightSilhouette.ts";
import {
  buildSilhouetteGeometry,
  type VisibleFaces
} from "./silhouetteGeometry.ts";

// CONSTANTS
const kCameraFromCenter = new THREE.Vector3();

export type HighlightBoxSilhouetteOptions = HighlightSilhouetteOptions;

export class BoxSilhouetteShape implements SilhouetteShape {
  #target: THREE.Mesh;

  constructor(
    target: THREE.Mesh
  ) {
    this.#target = target;
  }

  viewFrom(
    localCameraPosition: THREE.Vector3
  ): SilhouetteView {
    const bounds = geometryBounds(this.#target.geometry);
    const halfExtents = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const center = bounds.getCenter(new THREE.Vector3());
    const { x, y, z } = kCameraFromCenter.subVectors(localCameraPosition, center);
    const faces: VisibleFaces = {
      posX: x > halfExtents.x,
      negX: x < -halfExtents.x,
      posY: y > halfExtents.y,
      negY: y < -halfExtents.y,
      posZ: z > halfExtents.z,
      negZ: z < -halfExtents.z
    };

    return {
      key: JSON.stringify([halfExtents.toArray(), center.toArray(), faces]),
      build: (rings) => {
        const built = buildSilhouetteGeometry({ ...rings, halfExtents, faces });
        built.geometry.translate(center.x, center.y, center.z);

        return built;
      }
    };
  }
}

export class HighlightBoxSilhouette extends HighlightSilhouette {
  constructor(
    options: HighlightBoxSilhouetteOptions
  ) {
    super(new BoxSilhouetteShape(options.target), options);
  }
}
