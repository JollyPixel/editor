// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  HighlightSilhouette,
  type HighlightSilhouetteOptions,
  type SilhouetteShape,
  type SilhouetteView
} from "./HighlightSilhouette.ts";
import { BoxSilhouetteShape } from "./HighlightBoxSilhouette.ts";
import { ContourTopology } from "./ContourTopology.ts";
import { MeshContour } from "./meshContour.ts";

export type HighlightMeshSilhouetteOptions = HighlightSilhouetteOptions;

class MeshSilhouetteShape implements SilhouetteShape {
  #target: THREE.Mesh;
  #box: BoxSilhouetteShape;
  #contour: MeshContour | null = null;

  constructor(
    target: THREE.Mesh
  ) {
    this.#target = target;
    this.#box = new BoxSilhouetteShape(target);
  }

  viewFrom(
    localCameraPosition: THREE.Vector3
  ): SilhouetteView {
    const { geometry } = this.#target;
    const drawsBox = geometry instanceof THREE.BoxGeometry ||
      geometry instanceof THREE.InstancedBufferGeometry;
    if (drawsBox) {
      const view = this.#box.viewFrom(localCameraPosition);

      return {
        ...view,
        key: `box:${view.key}`
      };
    }

    const topology = ContourTopology.scan(geometry);
    if (this.#contour?.topology !== topology) {
      this.#contour = new MeshContour(topology);
    }

    return this.#contour.viewFrom(localCameraPosition);
  }
}

export class HighlightMeshSilhouette extends HighlightSilhouette {
  constructor(
    options: HighlightMeshSilhouetteOptions
  ) {
    super(new MeshSilhouetteShape(options.target), options);
  }
}
