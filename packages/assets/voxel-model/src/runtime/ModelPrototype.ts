// Import Third-party Dependencies
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Import Internal Dependencies
import type { ModelDocument } from "../model/index.ts";
import { ModelCopy } from "./ModelCopy.ts";
import {
  ModelView,
  type ModelViewTexture
} from "./ModelView.ts";
import type { VoxelModelView } from "./VoxelModelSource.ts";

type BlockMaterial = THREE.MeshStandardMaterial;

export class ModelPrototype {
  readonly #document: ModelDocument;
  readonly #texture: ModelViewTexture;
  #blocks: THREE.Object3D | null = null;
  #baked: THREE.Object3D | null = null;

  constructor(
    document: ModelDocument,
    texture: ModelViewTexture
  ) {
    this.#document = document;
    this.#texture = texture;
  }

  copy(
    baked: boolean
  ): VoxelModelView {
    return new ModelCopy(baked ? this.#bakedRoot() : this.#blocksRoot());
  }

  dispose(): void {
    const materials = new Set<BlockMaterial>();
    const roots = new Set([this.#blocks, this.#baked]);
    for (const root of roots) {
      root?.traverse((object) => {
        if (isBlockMesh(object)) {
          object.geometry.dispose();
          materials.add(object.material);
        }
      });
    }
    for (const material of materials) {
      material.dispose();
    }
    this.#blocks = null;
    this.#baked = null;
  }

  #blocksRoot(): THREE.Object3D {
    if (this.#blocks === null) {
      const view = new ModelView({
        document: this.#document,
        texture: this.#texture
      });
      view.freeze();
      shareBlockMaterials(view.root);
      this.#blocks = view.root;
    }

    return this.#blocks;
  }

  #bakedRoot(): THREE.Object3D {
    this.#baked ??= bakeBlocks(this.#blocksRoot()) ?? this.#blocksRoot();

    return this.#baked;
  }
}

function shareBlockMaterials(
  root: THREE.Object3D
): void {
  const shared = new Map<string, BlockMaterial>();
  root.traverse((object) => {
    if (!isBlockMesh(object)) {
      return;
    }

    const key = materialKey(object.material);
    const existing = shared.get(key);
    if (existing === undefined) {
      shared.set(key, object.material);
    }
    else if (existing !== object.material) {
      object.material.dispose();
      object.material = existing;
    }
  });
}

function bakeBlocks(
  root: THREE.Object3D
): THREE.Object3D | null {
  root.updateMatrixWorld(true);
  const parts = new Map<BlockMaterial, THREE.BufferGeometry[]>();
  root.traverse((object) => {
    if (isBlockMesh(object)) {
      const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
      const list = parts.get(object.material) ?? [];
      list.push(geometry);
      parts.set(object.material, list);
    }
  });

  const baked = new THREE.Group();
  for (const [material, geometries] of parts) {
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) {
      geometry.dispose();
    }
    if (merged === null) {
      baked.traverse((object) => {
        if (isBlockMesh(object)) {
          object.geometry.dispose();
        }
      });

      return null;
    }
    baked.add(new THREE.Mesh(merged, material));
  }

  return baked;
}

function isBlockMesh(
  object: THREE.Object3D
): object is THREE.Mesh<THREE.BufferGeometry, BlockMaterial> {
  const mesh = object as Partial<THREE.Mesh>;

  return mesh.isMesh === true && !Array.isArray(mesh.material);
}

function materialKey(
  material: BlockMaterial
): string {
  return JSON.stringify([
    material.color.getHex(),
    material.emissive.getHex(),
    material.emissiveIntensity,
    material.roughness,
    material.metalness,
    material.opacity,
    material.transparent,
    material.depthWrite,
    material.alphaTest,
    material.side,
    material.map?.id ?? null
  ]);
}
