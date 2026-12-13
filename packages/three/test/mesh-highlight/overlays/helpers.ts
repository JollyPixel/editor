// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { HighlightSilhouette } from "#src/index.ts";

// CONSTANTS
const kLinePositions = [0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0];

export type SilhouettePass = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

class PulledGeometry extends THREE.InstancedBufferGeometry {
  #bounds: THREE.Box3;

  constructor(
    bounds: THREE.Box3
  ) {
    super();
    this.#bounds = bounds;
    this.setAttribute("position", createLinePositions());
  }

  override computeBoundingBox(): void {
    this.boundingBox = this.#bounds.clone();
  }
}

export function createLinePositions(): THREE.Float32BufferAttribute {
  return new THREE.Float32BufferAttribute(kLinePositions, 3);
}

export function createPulledMesh(
  minX: number
): THREE.Mesh {
  return new THREE.Mesh(new PulledGeometry(new THREE.Box3(
    new THREE.Vector3(minX, 0, 0),
    new THREE.Vector3(minX + 1, 1, 1)
  )));
}

export function outlineBounds(
  overlay: HighlightSilhouette
): THREE.Box3 {
  overlay.geometry.computeBoundingBox();
  if (overlay.geometry.boundingBox === null) {
    throw new Error("outlineBounds: the outline geometry has no bounding box.");
  }

  return overlay.geometry.boundingBox;
}

export function findBackPass(
  overlay: HighlightSilhouette
): SilhouettePass | undefined {
  return overlay.children.find(
    (child): child is SilhouettePass => (
      child instanceof THREE.Mesh && child.material.depthFunc === THREE.GreaterDepth
    )
  );
}

export function colorAt(
  geometry: THREE.BufferGeometry,
  index: number
): THREE.Color {
  const attribute = geometry.getAttribute("color");

  return new THREE.Color(attribute.getX(index), attribute.getY(index), attribute.getZ(index));
}

export function readLastColor(
  geometry: THREE.BufferGeometry
): THREE.Color {
  return colorAt(geometry, geometry.getAttribute("position").count - 1);
}
