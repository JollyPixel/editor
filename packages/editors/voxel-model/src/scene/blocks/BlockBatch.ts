// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { BlockMesh } from "@jolly-pixel/asset.voxel-model/runtime";

// Import Internal Dependencies
import { BatchPart } from "./BatchPart.ts";
import type { ModelBlock } from "./ModelBlock.ts";

export class BlockBatch {
  readonly #scene: THREE.Scene;
  #parts: BatchPart[] = [];
  #batch: BlockMesh | null = null;

  constructor(
    scene: THREE.Scene
  ) {
    this.#scene = scene;
  }

  update(
    blocks: Iterable<ModelBlock>,
    selected: string | null
  ): void {
    const meshes: BlockMesh[] = [];
    for (const block of blocks) {
      if (
        !block.visible ||
        block.uuid === selected ||
        block.shape.type !== "box" ||
        block.surface !== null
      ) {
        continue;
      }

      const { mesh } = block;
      if (meshes.length > 0 && mesh.material.map !== meshes[0].material.map) {
        continue;
      }

      mesh.updateWorldMatrix(true, false);
      if (mesh.matrixWorld.determinant() > 0) {
        meshes.push(mesh);
      }
    }

    if (meshes.length < 2) {
      this.dispose();

      return;
    }

    if (
      this.#batch === null ||
      this.#batch.material.map !== meshes[0].material.map ||
      meshes.length !== this.#parts.length ||
      this.#parts.some((part, index) => !part.matches(meshes[index]))
    ) {
      this.dispose();

      const geometry = mergeGeometries(meshes.map((mesh) => mesh.geometry));
      if (geometry === null) {
        return;
      }

      this.#batch = new THREE.Mesh(geometry, meshes[0].material.clone());
      this.#batch.castShadow = true;
      this.#batch.receiveShadow = true;

      let offset = 0;
      for (const mesh of meshes) {
        this.#parts.push(new BatchPart(mesh, offset));
        mesh.material.visible = false;
        offset += mesh.geometry.getAttribute("position").count;
      }

      this.#scene.add(this.#batch);
    }

    const { geometry } = this.#batch;
    let changed = false;
    for (const part of this.#parts) {
      if (part.update(geometry)) {
        changed = true;
      }
    }

    if (changed) {
      geometry.getAttribute("position").needsUpdate = true;
      geometry.getAttribute("normal").needsUpdate = true;
      geometry.computeBoundingSphere();
    }
  }

  dispose(): void {
    if (this.#batch === null) {
      return;
    }

    for (const { mesh } of this.#parts) {
      mesh.material.visible = true;
    }

    this.#batch.removeFromParent();
    this.#batch.geometry.dispose();
    this.#batch.material.dispose();
    this.#batch = null;
    this.#parts = [];
  }
}
