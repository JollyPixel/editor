// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type {
  VoxelChunkCollision,
  VoxelCollider
} from "../collision/VoxelCollider.ts";
import type { VoxelInspector } from "../inspector/index.ts";
import {
  PulledChunkMesh,
  type ChunkGeometryKey,
  type MeshBuildStats,
  type PulledChunkGeometry,
  type VoxelMeshBuilder
} from "../meshing/index.ts";
import type { VoxelChunk } from "../../document/world/storage/VoxelChunk.ts";
import type { IterableLayerChunk } from "../../document/world/VoxelWorld.ts";
import type { VoxelCoord } from "../../document/world/types.ts";
import { NOOP_LOGGER, type VoxelLogger } from "../../VoxelLogger.ts";
import type { ChunkMaterialCache } from "../shading/ChunkMaterialCache.ts";
import type { ChunkLightTextures } from "../lighting/ChunkLightTextures.ts";
import type { LightChunkKey } from "../lighting/LightGrid.ts";
import type {
  ChunkMeshLayout,
  ChunkMeshTarget
} from "./ChunkMeshLayout.ts";
import type { ChunkViewport } from "./ChunkViewport.ts";
import {
  disposeChunkMeshes,
  placeChunkMeshes,
  swapFarMaterials
} from "./chunkMeshes.ts";
import { ChunkMeshEntry } from "./ChunkMeshEntry.ts";
import { RenderRegions } from "./RenderRegions.ts";

export interface ChunkRebuildPlan {
  target: ChunkMeshTarget;
  members: readonly IterableLayerChunk[];
  origin: VoxelCoord;
  far: boolean;
}

export interface ChunkMeshStoreOptions {
  root: THREE.Group;
  layout: ChunkMeshLayout;
  meshBuilder: VoxelMeshBuilder;
  materials: ChunkMaterialCache;
  inspector: VoxelInspector;
  collider?: VoxelCollider | null;
  light?: ChunkLightTextures | null;
  logger?: VoxelLogger;
  /**
   * @default false
   */
  castShadow?: boolean;
  /**
   * @default false
   */
  receiveShadow?: boolean;
}

export class ChunkMeshStore {
  readonly regions: RenderRegions;

  #entries = new Map<string, ChunkMeshEntry>();
  #placements = new Map<VoxelChunk, string>();
  #root: THREE.Group;
  #layout: ChunkMeshLayout;
  #meshBuilder: VoxelMeshBuilder;
  #materials: ChunkMaterialCache;
  #inspector: VoxelInspector;
  #collider: VoxelCollider | null;
  #light: ChunkLightTextures | null;
  #logger: VoxelLogger;
  #castShadow: boolean;
  #receiveShadow: boolean;
  #version = 0;

  constructor(
    options: ChunkMeshStoreOptions
  ) {
    const {
      root,
      layout,
      meshBuilder,
      materials,
      inspector,
      collider = null,
      light = null,
      logger = NOOP_LOGGER,
      castShadow = false,
      receiveShadow = false
    } = options;

    this.regions = new RenderRegions(root, materials);
    this.#root = root;
    this.#layout = layout;
    this.#meshBuilder = meshBuilder;
    this.#materials = materials;
    this.#inspector = inspector;
    this.#collider = collider;
    this.#light = light;
    this.#logger = logger;
    this.#castShadow = castShadow;
    this.#receiveShadow = receiveShadow;
  }

  * [Symbol.iterator](): IterableIterator<[string, ChunkMeshEntry]> {
    yield* this.#entries;
  }

  get version(): number {
    return this.#version + this.regions.version;
  }

  entries(): IterableIterator<ChunkMeshEntry> {
    return this.#entries.values();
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

  targetContaining(
    chunk: VoxelChunk
  ): ChunkMeshTarget | undefined {
    const key = this.#placements.get(chunk);

    return key === undefined ? undefined : this.#entries.get(key)?.target;
  }

  rebuild(
    target: ChunkMeshTarget,
    viewport: ChunkViewport
  ): void {
    const plan = this.plan(target, viewport);
    if (plan !== null) {
      this.build(plan);
    }
  }

  build(
    plan: ChunkRebuildPlan
  ): void {
    const geometries = this.#meshBuilder.buildChunkGeometries(plan.members);
    this.install(plan, geometries, this.#meshBuilder.stats);
  }

  plan(
    target: ChunkMeshTarget,
    viewport: ChunkViewport
  ): ChunkRebuildPlan | null {
    const { key } = target;
    const members = this.#layout.collectMembers(target);
    if (members.length === 0) {
      this.remove(key);

      return null;
    }

    this.#logger.debug(`Rebuilding chunk '${key}'`);
    const [first] = members;
    const origin = this.#layout.chunkWorldOrigin(first.layer, first.chunk);
    const far = viewport.isFar(origin, this.#entries.get(key)?.far);

    return {
      target,
      members,
      origin,
      far
    };
  }

  install(
    plan: ChunkRebuildPlan,
    geometries: Map<ChunkGeometryKey, PulledChunkGeometry>,
    stats: MeshBuildStats
  ): void {
    const {
      target,
      members,
      origin,
      far
    } = plan;
    const { key } = target;
    const [first] = members;
    this.#discard(key);

    const light = this.#light?.resolveLightTexture(target) ?? null;
    for (const geometry of geometries.values()) {
      geometry.light = light;
    }
    const { meshes, geometryKeys } = placeChunkMeshes(
      this.#root,
      this.#materials,
      geometries,
      {
        name: `voxel_chunk_${key}`,
        origin,
        scale: 1,
        far,
        visible: true,
        castShadow: this.#castShadow,
        receiveShadow: this.#receiveShadow
      },
      (geometry, material) => new PulledChunkMesh(geometry, material)
    );
    this.#version++;

    const entry = new ChunkMeshEntry({
      target,
      origin,
      members,
      meshes,
      geometryKeys,
      far
    });
    this.#entries.set(key, entry);
    this.regions.add(entry);

    for (const { chunk } of members) {
      this.#placements.set(chunk, key);
    }
    this.#inspector.registerChunk(
      key,
      meshes,
      stats,
      {
        origin,
        size: first.chunk.size
      }
    );

    if (this.#collider) {
      this.#logger.debug(
        `Rebuilding collision for chunk '${key}'`,
        { origin }
      );

      this.#collider.rebuildChunk(key, chunkCollision(
        origin,
        members.map(({ chunk }) => chunk),
        geometries,
        () => this.#layout.collectNeighbours(target)
      ));
    }
  }

  refreshLight(
    changed: ReadonlySet<LightChunkKey>
  ): void {
    const light = this.#light;
    if (light === null || changed.size === 0) {
      return;
    }

    for (const entry of this.#entries.values()) {
      const { target, meshes } = entry;
      if (meshes.length === 0 || !light.affects(target, changed)) {
        continue;
      }

      const texture = light.rebuild(target);
      for (const mesh of meshes) {
        mesh.geometry.light = texture;
      }
      this.regions.refresh(entry);
    }
  }

  applyFar(
    changes: Iterable<[key: string, far: boolean]>
  ): void {
    const released: THREE.Material[] = [];

    for (const [key, far] of changes) {
      const entry = this.#entries.get(key);
      if (!entry) {
        continue;
      }

      if (swapFarMaterials(this.#materials, entry, far, 1, released)) {
        this.regions.refresh(entry);
        this.#version++;
      }
      entry.far = far;
    }

    for (const material of released) {
      this.#materials.release(material);
    }
  }

  remove(
    key: string
  ): void {
    this.#logger.debug(`Removing chunk '${key}'`);

    this.#discard(key);
    this.#light?.release(key);
    this.#collider?.removeChunk(key);
  }

  unload(
    key: string
  ): void {
    this.#inspector.unregisterChunk(key);
    this.#light?.release(key);

    const entry = this.#entries.get(key);
    if (entry) {
      this.#disposeMeshes(entry);
      entry.meshes = [];
      entry.geometryKeys = [];
      entry.visible = false;
    }
  }

  cull(
    key: string,
    culled: boolean
  ): void {
    const entry = this.#entries.get(key);
    if (!entry) {
      return;
    }

    if (entry.visible === culled && entry.meshes.length > 0) {
      this.#version++;
    }
    entry.visible = !culled;
    this.#show(key, entry);
  }

  cover(
    key: string,
    covered: boolean
  ): void {
    const entry = this.#entries.get(key);
    if (!entry || entry.covered === covered) {
      return;
    }

    this.#version++;
    entry.covered = covered;
    this.#show(key, entry);
  }

  #show(
    key: string,
    entry: ChunkMeshEntry
  ): void {
    this.regions.show(entry);
    this.#inspector.cullChunk(key, !entry.drawn);
  }

  clear(): void {
    this.regions.clear();
    this.#inspector.clear();
    this.#light?.clear();

    for (const [key, entry] of this.#entries) {
      this.#disposeMeshes(entry);
      this.#collider?.removeChunk(key);
    }
    this.#entries.clear();
    this.#placements.clear();
  }

  * #meshes(): IterableIterator<THREE.Mesh> {
    yield* this.regions.meshes();
    for (const entry of this.#entries.values()) {
      yield* entry.meshes;
    }
  }

  #discard(
    key: string
  ): void {
    this.#inspector.unregisterChunk(key);

    const entry = this.#entries.get(key);
    if (!entry) {
      return;
    }

    this.#disposeMeshes(entry);
    this.#entries.delete(key);
    for (const { chunk } of entry.members) {
      if (this.#placements.get(chunk) === key) {
        this.#placements.delete(chunk);
      }
    }
  }

  #disposeMeshes(
    entry: ChunkMeshEntry
  ): void {
    if (entry.meshes.length > 0) {
      this.#version++;
    }
    this.regions.remove(entry);
    disposeChunkMeshes(this.#root, this.#materials, entry.meshes);
  }
}

function chunkCollision(
  origin: VoxelCoord,
  chunks: readonly VoxelChunk[],
  geometries: Map<ChunkGeometryKey, PulledChunkGeometry>,
  collectNeighbours: () => VoxelChunk[][]
): VoxelChunkCollision {
  let indexed: Map<ChunkGeometryKey, THREE.BufferGeometry> | null = null;
  let neighbours: VoxelChunk[][] | null = null;

  return {
    origin,
    chunks,
    get neighbours() {
      neighbours ??= collectNeighbours();

      return neighbours;
    },
    get geometries() {
      indexed ??= collisionGeometries(geometries);

      return indexed;
    }
  };
}

function collisionGeometries(
  geometries: Map<ChunkGeometryKey, PulledChunkGeometry>
): Map<ChunkGeometryKey, THREE.BufferGeometry> {
  const result = new Map<ChunkGeometryKey, THREE.BufferGeometry>();
  for (const [key, geometry] of geometries) {
    result.set(key, geometry.toIndexedGeometry());
  }

  return result;
}
