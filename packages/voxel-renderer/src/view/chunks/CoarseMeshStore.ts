// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import {
  PulledChunkMesh,
  type ChunkGeometryKey,
  type PulledChunkGeometry
} from "../meshing/index.ts";
import type { ChunkMaterialCache } from "../shading/ChunkMaterialCache.ts";
import type { CoarseNode } from "./CoarseLevels.ts";
import {
  disposeChunkMeshes,
  placeChunkMeshes,
  swapFarMaterials
} from "./chunkMeshes.ts";

export interface CoarseMeshEntry {
  node: CoarseNode;
  meshes: CoarseChunkMesh[];
  geometryKeys: ChunkGeometryKey[];
  far: boolean;
  visible: boolean;
}

export interface CoarseMeshStoreOptions {
  root: THREE.Group;
  materials: ChunkMaterialCache;
}

export class CoarseChunkMesh extends PulledChunkMesh {
  override raycast(): void {
    return;
  }
}

export class CoarseMeshStore {
  #entries = new Map<string, CoarseMeshEntry>();
  #root: THREE.Group;
  #materials: ChunkMaterialCache;
  #castShadow = false;
  #receiveShadow = false;
  #version = 0;

  constructor(
    options: CoarseMeshStoreOptions
  ) {
    this.#root = options.root;
    this.#materials = options.materials;
  }

  * [Symbol.iterator](): IterableIterator<[string, CoarseMeshEntry]> {
    yield* this.#entries;
  }

  get size(): number {
    return this.#entries.size;
  }

  get version(): number {
    return this.#version;
  }

  get castShadow(): boolean {
    return this.#castShadow;
  }

  set castShadow(
    value: boolean
  ) {
    this.#castShadow = value;
    for (const mesh of this.#meshes()) {
      mesh.castShadow = value;
    }
  }

  get receiveShadow(): boolean {
    return this.#receiveShadow;
  }

  set receiveShadow(
    value: boolean
  ) {
    this.#receiveShadow = value;
    for (const mesh of this.#meshes()) {
      mesh.receiveShadow = value;
    }
  }

  has(
    key: string
  ): boolean {
    return this.#entries.has(key);
  }

  install(
    node: CoarseNode,
    geometries: Map<ChunkGeometryKey, PulledChunkGeometry>,
    far: boolean
  ): void {
    const visible = this.#entries.get(node.key)?.visible ?? false;
    this.remove(node.key);

    const { meshes, geometryKeys } = placeChunkMeshes(
      this.#root,
      this.#materials,
      geometries,
      {
        name: `voxel_${node.key}`,
        origin: node.origin,
        scale: node.scale,
        far,
        visible,
        castShadow: this.#castShadow,
        receiveShadow: this.#receiveShadow
      },
      (geometry, material) => new CoarseChunkMesh(geometry, material)
    );
    this.#entries.set(node.key, {
      node,
      meshes,
      geometryKeys,
      far,
      visible
    });
    this.#version++;
  }

  show(
    key: string,
    visible: boolean
  ): void {
    const entry = this.#entries.get(key);
    if (!entry || entry.visible === visible) {
      return;
    }

    entry.visible = visible;
    for (const mesh of entry.meshes) {
      mesh.visible = visible;
    }
    this.#version++;
  }

  applyFar(
    key: string,
    far: boolean
  ): void {
    const entry = this.#entries.get(key);
    if (!entry || entry.far === far) {
      return;
    }

    const released: THREE.Material[] = [];
    entry.far = far;
    if (swapFarMaterials(this.#materials, entry, far, entry.node.scale, released)) {
      this.#version++;
    }
    for (const material of released) {
      this.#materials.release(material);
    }
  }

  remove(
    key: string
  ): void {
    const entry = this.#entries.get(key);
    if (entry === undefined) {
      return;
    }

    disposeChunkMeshes(this.#root, this.#materials, entry.meshes);
    this.#entries.delete(key);
    this.#version++;
  }

  clear(): void {
    if (this.#entries.size === 0) {
      return;
    }

    for (const entry of this.#entries.values()) {
      disposeChunkMeshes(this.#root, this.#materials, entry.meshes);
    }
    this.#entries.clear();
    this.#version++;
  }

  * #meshes(): IterableIterator<CoarseChunkMesh> {
    for (const entry of this.#entries.values()) {
      yield* entry.meshes;
    }
  }
}
