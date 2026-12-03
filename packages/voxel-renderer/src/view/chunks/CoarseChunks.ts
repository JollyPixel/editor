// Import Internal Dependencies
import type { VoxelCoord } from "../../document/world/types.ts";
import type {
  ChunkGeometryKey,
  PulledChunkGeometry,
  VoxelMeshBuilder
} from "../meshing/index.ts";
import { CoarseMeshers } from "../meshing/coarse/CoarseMeshers.ts";
import type {
  MeshableLayerVisibility,
  MeshableWorld
} from "../meshing/types.ts";
import type { ChunkMeshStore } from "./ChunkMeshStore.ts";
import type { ChunkViewport } from "./ChunkViewport.ts";
import type { CoarseMeshStore } from "./CoarseMeshStore.ts";
import {
  coarseColumnKey,
  coarseNodeAt,
  coarseNodeKey,
  type CoarseNode
} from "./CoarseLevels.ts";

export interface CoarseChunksOptions {
  world: MeshableWorld;
  meshBuilder: VoxelMeshBuilder;
  meshes: ChunkMeshStore;
  store: CoarseMeshStore;
  visibility?: MeshableLayerVisibility;
}

interface DesiredNode {
  node: CoarseNode;
  covers: string[];
}

export class CoarseChunks {
  #world: MeshableWorld;
  #meshers: CoarseMeshers;
  #meshes: ChunkMeshStore;
  #store: CoarseMeshStore;
  #visibility: MeshableLayerVisibility | undefined;
  #desired = new Map<string, DesiredNode>();
  #covered = new Set<string>();
  #columns = new Set<string>();
  #dirty = new Set<string>();
  #building = new Set<string>();
  #viewport: ChunkViewport | null = null;
  #meshVersion = -1;

  constructor(
    options: CoarseChunksOptions
  ) {
    this.#world = options.world;
    this.#meshers = new CoarseMeshers(options.world, options.meshBuilder);
    this.#meshes = options.meshes;
    this.#store = options.store;
    this.#visibility = options.visibility;
  }

  get pending(): number {
    let pending = 0;
    for (const key of this.#desired.keys()) {
      if (this.#needsBuild(key)) {
        pending++;
      }
    }

    return pending;
  }

  markChunkDirty(
    origin: Readonly<VoxelCoord>
  ): void {
    const maxLevel = this.#viewport?.coarse.maxLevel ?? 0;
    const { chunkSize } = this.#world;

    for (let level = 1; level <= maxLevel; level++) {
      const span = chunkSize * (2 ** level);
      const [minX, maxX] = nodeRange(origin.x, chunkSize, span);
      const [minY, maxY] = nodeRange(origin.y, chunkSize, span);
      const [minZ, maxZ] = nodeRange(origin.z, chunkSize, span);
      for (let nx = minX; nx <= maxX; nx++) {
        for (let ny = minY; ny <= maxY; ny++) {
          for (let nz = minZ; nz <= maxZ; nz++) {
            this.#markDirty(coarseNodeKey(level, nx, ny, nz));
          }
        }
      }
    }
  }

  update(
    viewport: ChunkViewport
  ): void {
    if (viewport.coarse.maxLevel === 0) {
      this.#viewport = viewport;
      this.clear();

      return;
    }

    const selects = this.#viewport === null ||
      viewport.differsFrom(this.#viewport) ||
      this.#meshes.version !== this.#meshVersion;
    if (selects) {
      this.#select(viewport);
      this.#show();
      this.#viewport = viewport;
      this.#meshVersion = this.#meshes.version;
    }
  }

  nextBuilds(): CoarseNode[] {
    const focus = this.#viewport?.focus;
    const nodes: CoarseNode[] = [];
    for (const { node } of this.#desired.values()) {
      if (this.#needsBuild(node.key)) {
        nodes.push(node);
      }
    }
    if (focus !== null && focus !== undefined) {
      nodes.sort(
        (a, b) => distanceSquared(a, focus) - distanceSquared(b, focus)
      );
    }

    return nodes;
  }

  startBuild(
    node: CoarseNode
  ): void {
    this.#dirty.delete(node.key);
    this.#building.add(node.key);
  }

  build(
    node: CoarseNode
  ): void {
    const { world, builder } = this.#meshers.prepare(node.level);
    const members = world.membersAt(
      node.cx,
      node.cy,
      node.cz,
      this.#visibility
    );
    this.install(node, builder.buildChunkGeometries(members));
  }

  install(
    node: CoarseNode,
    geometries: Map<ChunkGeometryKey, PulledChunkGeometry>
  ): void {
    this.#building.delete(node.key);
    const desired = this.#desired.get(node.key);
    if (desired === undefined) {
      for (const geometry of geometries.values()) {
        geometry.dispose();
      }

      return;
    }

    const far = this.#viewport?.isFar(node.origin, false, node.span) ?? false;
    this.#store.install(node, geometries, far);
    this.#reveal(desired);
  }

  retry(
    node: CoarseNode
  ): void {
    this.#building.delete(node.key);
    this.#dirty.add(node.key);
  }

  clear(): void {
    for (const key of this.#covered) {
      this.#meshes.cover(key, false);
    }
    this.#covered.clear();
    this.#desired.clear();
    this.#columns.clear();
    this.#dirty.clear();
    this.#building.clear();
    this.#meshVersion = -1;
    this.#store.clear();
  }

  #needsBuild(
    key: string
  ): boolean {
    return !this.#building.has(key) &&
      (!this.#store.has(key) || this.#dirty.has(key));
  }

  #markDirty(
    key: string
  ): void {
    if (this.#desired.has(key)) {
      this.#dirty.add(key);
    }
    else {
      this.#store.remove(key);
    }
  }

  #select(
    viewport: ChunkViewport
  ): void {
    const { chunkSize } = viewport;
    const desired = new Map<string, DesiredNode>();
    const columns = new Set<string>();
    const selected = (level: number, nx: number, nz: number) => this.#columns
      .has(coarseColumnKey(level, nx, nz));
    const half = chunkSize / 2;

    for (const [key, entry] of this.#meshes) {
      if (!entry.visible || entry.meshes.length === 0) {
        continue;
      }

      const cx = Math.floor((entry.origin.x + half) / chunkSize);
      const cy = Math.floor((entry.origin.y + half) / chunkSize);
      const cz = Math.floor((entry.origin.z + half) / chunkSize);
      const level = viewport.coarseLevelAt(cx, cz, selected);
      if (level === 0) {
        continue;
      }

      const nx = cx >> level;
      const nz = cz >> level;
      const node = coarseNodeAt(level, nx, cy >> level, nz, chunkSize);
      let target = desired.get(node.key);
      if (target === undefined) {
        target = {
          node,
          covers: []
        };
        desired.set(node.key, target);
      }
      target.covers.push(key);
      columns.add(coarseColumnKey(level, nx, nz));
    }

    this.#desired = desired;
    this.#columns = columns;

    const stale: string[] = [];
    for (const [key, entry] of this.#store) {
      if (desired.has(key)) {
        this.#store.applyFar(
          key,
          viewport.isFar(entry.node.origin, entry.far, entry.node.span)
        );
      }
      else if (
        this.#dirty.has(key) ||
        !viewport.contains(entry.node.origin, true, entry.node.span)
      ) {
        stale.push(key);
      }
    }
    for (const key of stale) {
      this.#store.remove(key);
      this.#dirty.delete(key);
    }
  }

  #show(): void {
    const covered = new Set<string>();
    for (const [key, { covers }] of this.#desired) {
      if (this.#store.has(key)) {
        for (const fineKey of covers) {
          covered.add(fineKey);
        }
      }
    }
    for (const fineKey of this.#covered) {
      if (!covered.has(fineKey)) {
        this.#meshes.cover(fineKey, false);
      }
    }
    for (const fineKey of covered) {
      this.#meshes.cover(fineKey, true);
    }
    this.#covered = covered;

    for (const [key] of this.#store) {
      this.#store.show(key, this.#desired.has(key));
    }
  }

  #reveal(
    desired: DesiredNode
  ): void {
    this.#store.show(desired.node.key, true);
    for (const fineKey of desired.covers) {
      this.#meshes.cover(fineKey, true);
      this.#covered.add(fineKey);
    }
  }
}

function nodeRange(
  origin: number,
  chunkSize: number,
  span: number
): [number, number] {
  return [
    Math.floor((origin - 1) / span),
    Math.floor((origin + chunkSize) / span)
  ];
}

function distanceSquared(
  node: CoarseNode,
  focus: Readonly<VoxelCoord>
): number {
  const half = node.span / 2;
  const dx = node.origin.x + half - focus.x;
  const dz = node.origin.z + half - focus.z;

  return (dx * dx) + (dz * dz);
}
