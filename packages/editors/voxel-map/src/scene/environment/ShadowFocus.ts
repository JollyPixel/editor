// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// CONSTANTS
const kPadding = 1;

export class ShadowFocus {
  readonly #radius: number;
  readonly #forward = new THREE.Vector3();
  #center: THREE.Vector3 | null = null;

  constructor(
    radius: number
  ) {
    this.#radius = radius;
  }

  fit(
    bounds: THREE.Box3 | null
  ): void {
    const fits = bounds !== null &&
      bounds.min.distanceTo(bounds.max) <= 2 * (this.#radius - kPadding);

    this.#center = fits ? bounds.getCenter(new THREE.Vector3()) : null;
  }

  copyTo(
    target: THREE.Vector3,
    camera: THREE.Camera
  ): void {
    if (this.#center !== null) {
      target.copy(this.#center);

      return;
    }

    camera.getWorldDirection(this.#forward);
    target
      .copy(camera.position)
      .addScaledVector(this.#forward, this.#radius * 0.5);
  }
}
