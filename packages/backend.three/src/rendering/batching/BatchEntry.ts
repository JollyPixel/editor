// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { BatchableMesh } from "./batchKey.ts";

export class BatchEntry {
  readonly mesh: BatchableMesh;
  readonly key: string;

  readonly #material: THREE.Material;
  readonly #geometry: THREE.BufferGeometry;
  readonly #castShadow: boolean;
  readonly #receiveShadow: boolean;
  readonly #layers: number;
  readonly #renderOrder: number;
  readonly #matrix = new THREE.Matrix4();
  #ownVisible = true;
  #hidden = false;
  #written = false;
  #shown = false;
  instanceId = -1;

  constructor(
    mesh: BatchableMesh,
    key: string
  ) {
    this.mesh = mesh;
    this.key = key;
    this.#material = mesh.material;
    this.#geometry = mesh.geometry;
    this.#castShadow = mesh.castShadow;
    this.#receiveShadow = mesh.receiveShadow;
    this.#layers = mesh.layers.mask;
    this.#renderOrder = mesh.renderOrder;
  }

  get material(): THREE.Material {
    return this.#material;
  }

  get geometry(): THREE.BufferGeometry {
    return this.#geometry;
  }

  get batched(): boolean {
    return this.instanceId !== -1;
  }

  get stale(): boolean {
    const { mesh } = this;

    return mesh.material !== this.#material ||
      mesh.geometry !== this.#geometry ||
      mesh.castShadow !== this.#castShadow ||
      mesh.receiveShadow !== this.#receiveShadow ||
      mesh.layers.mask !== this.#layers ||
      mesh.renderOrder !== this.#renderOrder;
  }

  hide(
    instanceId: number
  ): void {
    this.instanceId = instanceId;
    this.#written = false;
  }

  showSource(): void {
    if (this.#hidden) {
      this.#hidden = false;
      this.mesh.visible = this.#ownVisible;
    }
  }

  restore(): void {
    this.showSource();
    this.instanceId = -1;
  }

  write(
    batch: THREE.BatchedMesh,
    scene: THREE.Object3D
  ): void {
    const { mesh } = this;
    if (!this.#hidden) {
      this.#ownVisible = mesh.visible;
      this.#hidden = true;
    }
    mesh.visible = false;

    const shown = this.#ownVisible && isShownIn(mesh.parent, scene);
    if (!this.#written || shown !== this.#shown) {
      batch.setVisibleAt(this.instanceId, shown);
      this.#shown = shown;
    }
    if (shown && (!this.#written || !this.#matrix.equals(mesh.matrixWorld))) {
      this.#matrix.copy(mesh.matrixWorld);
      batch.setMatrixAt(this.instanceId, this.#matrix);
    }
    this.#written = true;
  }
}

function isShownIn(
  parent: THREE.Object3D | null,
  scene: THREE.Object3D
): boolean {
  let current = parent;
  while (current !== null) {
    if (current === scene) {
      return true;
    }
    if (!current.visible) {
      return false;
    }
    current = current.parent;
  }

  return false;
}
