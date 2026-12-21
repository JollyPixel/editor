// Import Third-party Dependencies
import * as THREE from "three";
import {
  LineSegmentsGeometry
} from "three/addons/lines/LineSegmentsGeometry.js";

// CONSTANTS
const kStride = 6;

export class SegmentsGeometry extends LineSegmentsGeometry {
  #values: Float32Array;
  #buffer: THREE.InstancedInterleavedBuffer;

  constructor(
    positions: ArrayLike<number>
  ) {
    super();

    this.#values = new Float32Array(positions.length);
    this.#buffer = new THREE.InstancedInterleavedBuffer(
      this.#values,
      kStride,
      1
    );
    this.setAttribute(
      "instanceStart",
      new THREE.InterleavedBufferAttribute(this.#buffer, 3, 0)
    );
    this.setAttribute(
      "instanceEnd",
      new THREE.InterleavedBufferAttribute(this.#buffer, 3, 3)
    );
    this.write(positions);
  }

  write(
    positions: ArrayLike<number>
  ): boolean {
    if (positions.length > this.#values.length) {
      return false;
    }

    this.#values.set(positions);
    this.#buffer.needsUpdate = true;
    this.instanceCount = positions.length / kStride;
    this.boundingBox = new THREE.Box3().setFromArray(
      this.#values.subarray(0, positions.length)
    );
    this.boundingSphere = this.boundingBox.getBoundingSphere(
      new THREE.Sphere()
    );

    return true;
  }
}
