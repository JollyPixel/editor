// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelModelView } from "./VoxelModelSource.ts";

export class ModelCopy implements VoxelModelView {
  readonly root: THREE.Object3D;

  #castShadow = false;
  #receiveShadow = false;

  constructor(
    prototype: THREE.Object3D
  ) {
    this.root = prototype.clone(true);
    this.#applyShadows();
  }

  get castShadow(): boolean {
    return this.#castShadow;
  }

  set castShadow(
    value: boolean
  ) {
    this.#castShadow = value;
    this.#applyShadows();
  }

  get receiveShadow(): boolean {
    return this.#receiveShadow;
  }

  set receiveShadow(
    value: boolean
  ) {
    this.#receiveShadow = value;
    this.#applyShadows();
  }

  dispose(): void {
    this.root.removeFromParent();
  }

  #applyShadows(): void {
    this.root.traverse((object) => {
      if (isMesh(object)) {
        object.castShadow = this.#castShadow;
        object.receiveShadow = this.#receiveShadow;
      }
    });
  }
}

function isMesh(
  object: THREE.Object3D
): object is THREE.Mesh {
  return (object as Partial<THREE.Mesh>).isMesh === true;
}
