// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import { LayerMask } from "@jolly-pixel/ecs";

interface ChildEvent {
  child: THREE.Object3D;
}

export class ActorLayers {
  #root: THREE.Object3D;
  #stopAt: (object: THREE.Object3D) => boolean;
  #layers = LayerMask.DEFAULT;
  #watched = new Set<THREE.Object3D>();

  readonly #onChildAdded = (
    event: ChildEvent
  ): void => {
    if (!this.#stopAt(event.child)) {
      this.#enter(event.child);
    }
  };

  readonly #onChildRemoved = (
    event: ChildEvent
  ): void => {
    if (this.#watched.has(event.child)) {
      this.#leave(event.child);
    }
  };

  constructor(
    root: THREE.Object3D,
    stopAt: (object: THREE.Object3D) => boolean
  ) {
    this.#root = root;
    this.#stopAt = stopAt;
  }

  apply(
    layers: LayerMask
  ): void {
    this.dispose();
    this.#layers = layers;
    this.#enter(this.#root);
  }

  dispose(): void {
    for (const object of this.#watched) {
      object.removeEventListener("childadded", this.#onChildAdded);
      object.removeEventListener("childremoved", this.#onChildRemoved);
    }
    this.#watched.clear();
  }

  #enter(
    object: THREE.Object3D
  ): void {
    object.layers.mask = this.#layers.bits | 0;
    if (!this.#layers.isDefault && !this.#watched.has(object)) {
      this.#watched.add(object);
      object.addEventListener("childadded", this.#onChildAdded);
      object.addEventListener("childremoved", this.#onChildRemoved);
    }
    for (const child of object.children) {
      if (!this.#stopAt(child)) {
        this.#enter(child);
      }
    }
  }

  #leave(
    object: THREE.Object3D
  ): void {
    object.layers.mask = LayerMask.DEFAULT.bits;
    if (this.#watched.delete(object)) {
      object.removeEventListener("childadded", this.#onChildAdded);
      object.removeEventListener("childremoved", this.#onChildRemoved);
    }
    for (const child of object.children) {
      if (!this.#stopAt(child)) {
        this.#leave(child);
      }
    }
  }
}
