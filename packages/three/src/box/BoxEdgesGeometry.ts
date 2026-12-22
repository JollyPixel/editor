// Import Third-party Dependencies
import * as THREE from "three";
import {
  LineSegmentsGeometry
} from "three/addons/lines/LineSegmentsGeometry.js";

// CONSTANTS
export const BOX_EDGE_PAIRS: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7]
];

const kPositionStride = 6;
const kCornerUnits: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1],
  [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]
];

export class BoxEdgesGeometry extends LineSegmentsGeometry {
  #values: Float32Array;
  #positions: THREE.InstancedInterleavedBuffer;
  #size = new THREE.Vector3();

  constructor(
    size: THREE.Vector3Like = { x: 1, y: 1, z: 1 }
  ) {
    super();

    this.#values = new Float32Array(
      BOX_EDGE_PAIRS.length * kPositionStride
    );
    this.#positions = new THREE.InstancedInterleavedBuffer(
      this.#values,
      kPositionStride,
      1
    );
    this.setAttribute(
      "instanceStart",
      new THREE.InterleavedBufferAttribute(this.#positions, 3, 0)
    );
    this.setAttribute(
      "instanceEnd",
      new THREE.InterleavedBufferAttribute(this.#positions, 3, 3)
    );
    this.instanceCount = BOX_EDGE_PAIRS.length;

    this.resize(size);
  }

  copySizeTo(
    target = new THREE.Vector3()
  ): THREE.Vector3 {
    return target.copy(this.#size);
  }

  resize(
    size: THREE.Vector3Like
  ): boolean {
    if (
      this.#size.x === size.x &&
      this.#size.y === size.y &&
      this.#size.z === size.z
    ) {
      return false;
    }

    this.#size.set(size.x, size.y, size.z);
    let offset = 0;
    for (const pair of BOX_EDGE_PAIRS) {
      for (const corner of pair) {
        const [unitX, unitY, unitZ] = kCornerUnits[corner];
        this.#values[offset++] = unitX * size.x;
        this.#values[offset++] = unitY * size.y;
        this.#values[offset++] = unitZ * size.z;
      }
    }
    this.#positions.needsUpdate = true;
    this.computeBoundingBox();
    this.computeBoundingSphere();

    return true;
  }
}
