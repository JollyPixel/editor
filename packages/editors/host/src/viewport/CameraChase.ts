// Import Third-party Dependencies
import * as THREE from "three";
import type { PeerFrustumPose } from "@jolly-pixel/three/network";

// CONSTANTS
const kSmoothingSeconds = 0.08;
const kArrivedWithin = 1e-3;

export class CameraChase {
  #position = new THREE.Vector3();
  #quaternion = new THREE.Quaternion();
  #aimedPosition = new THREE.Vector3();
  #aimedQuaternion = new THREE.Quaternion();
  #placed = false;
  #moving = false;

  get moving(): boolean {
    return this.#moving;
  }

  aim(
    pose: PeerFrustumPose
  ): void {
    const { x, y, z } = pose.position;
    const { x: qx, y: qy, z: qz, w: qw } = pose.quaternion;
    const aimed = this.#aimedPosition;
    const turned = this.#aimedQuaternion;
    if (
      this.#placed &&
      aimed.x === x && aimed.y === y && aimed.z === z &&
      turned.x === qx && turned.y === qy && turned.z === qz && turned.w === qw
    ) {
      return;
    }

    this.#aimedPosition.copy(pose.position);
    this.#aimedQuaternion.copy(pose.quaternion);
    this.#moving = true;
  }

  step(
    deltaSeconds: number
  ): PeerFrustumPose | null {
    if (!this.#moving) {
      return null;
    }

    const blend = this.#placed ?
      1 - Math.exp(-Math.max(deltaSeconds, 0) / kSmoothingSeconds) :
      1;
    this.#position.lerp(this.#aimedPosition, blend);
    this.#quaternion.slerp(this.#aimedQuaternion, blend);
    if (
      this.#position.distanceTo(this.#aimedPosition) <= kArrivedWithin &&
      this.#quaternion.angleTo(this.#aimedQuaternion) <= kArrivedWithin
    ) {
      this.#position.copy(this.#aimedPosition);
      this.#quaternion.copy(this.#aimedQuaternion);
      this.#moving = false;
    }
    this.#placed = true;
    const { x, y, z } = this.#position;
    const { x: qx, y: qy, z: qz, w: qw } = this.#quaternion;

    return {
      position: { x, y, z },
      quaternion: { x: qx, y: qy, z: qz, w: qw }
    };
  }

  release(): void {
    this.#placed = false;
    this.#moving = false;
  }
}
