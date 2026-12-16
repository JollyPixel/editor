// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { Vec3 } from "../../document/geometry/faceDirection.ts";
import type { VoxelCoord } from "../../document/world/types.ts";
import {
  PULLED_CELL_BITS,
  PULLED_MAX_FACES,
  PulledChunkGeometry,
  PulledChunkMesh
} from "../meshing/index.ts";
import type { ChunkMaterialCache } from "../shading/ChunkMaterialCache.ts";
import type { ChunkMeshEntry } from "./ChunkMeshEntry.ts";
import type { RegionLayout } from "./RegionLayout.ts";

// CONSTANTS
const kRegionChunks = 2;
const kShiftedAxes: Readonly<Record<GroupedLayout, Vec3>> = {
  world: [0, 0, 0],
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
  xy: [1, 1, 0],
  xz: [1, 0, 1],
  yz: [0, 1, 1],
  xyz: [1, 1, 1]
};

export type GroupedLayout = Exclude<RegionLayout, "off">;

interface Region {
  readonly key: string;
  readonly origin: THREE.Vector3;
  readonly sources: Map<PulledChunkMesh, ChunkMeshEntry>;
  mesh: PulledChunkMesh | null;
}

export class RenderRegions {
  #root: THREE.Group;
  #materials: Pick<ChunkMaterialCache, "customized">;
  #regions = new Map<string, Region>();
  #membership = new Map<PulledChunkMesh, Region>();
  #dirty = new Set<Region>();
  #layout: RegionLayout = "off";
  #version = 0;

  constructor(
    root: THREE.Group,
    materials: Pick<ChunkMaterialCache, "customized">
  ) {
    this.#root = root;
    this.#materials = materials;
  }

  get version(): number {
    return this.#version;
  }

  get pending(): number {
    return this.#dirty.size;
  }

  get layout(): RegionLayout {
    return this.#layout;
  }

  configure(
    layout: RegionLayout,
    entries: Iterable<ChunkMeshEntry>
  ): void {
    this.clear();
    this.#layout = layout;
    for (const entry of entries) {
      this.add(entry);
    }
  }

  add(
    entry: ChunkMeshEntry
  ): void {
    const { size } = entry.members[0].chunk;
    if (
      this.#layout === "off" ||
      this.#materials.customized ||
      entry.target.kind !== "cell" ||
      size * kRegionChunks > (1 << PULLED_CELL_BITS)
    ) {
      return;
    }

    const { x, y, z } = regionOrigin(entry.origin, size, this.#layout);
    for (const mesh of entry.meshes) {
      const { geometry, material } = mesh;
      if (
        material.transparent ||
        geometry.light !== null ||
        geometry.blends !== null
      ) {
        continue;
      }

      const key = `${x},${y},${z}:${material.id}`;
      let region = this.#regions.get(key);
      if (region === undefined) {
        region = {
          key,
          origin: new THREE.Vector3(x, y, z),
          sources: new Map(),
          mesh: null
        };
        this.#regions.set(key, region);
      }

      this.#release(region);
      region.sources.set(mesh, entry);
      this.#membership.set(mesh, region);
      this.#dirty.add(region);
    }
  }

  remove(
    entry: ChunkMeshEntry
  ): void {
    for (const mesh of entry.meshes) {
      const region = this.#membership.get(mesh);
      if (region === undefined) {
        continue;
      }

      this.#release(region);
      this.#membership.delete(mesh);
      region.sources.delete(mesh);
      if (region.sources.size === 0) {
        this.#regions.delete(region.key);
        this.#dirty.delete(region);
      }
      else {
        this.#dirty.add(region);
      }
    }
  }

  refresh(
    entry: ChunkMeshEntry
  ): void {
    this.remove(entry);
    this.add(entry);
  }

  show(
    entry: ChunkMeshEntry
  ): void {
    for (const mesh of entry.meshes) {
      const region = this.#membership.get(mesh);
      if (region === undefined) {
        mesh.visible = entry.drawn;
      }
      else {
        this.#sync(region);
      }
    }
  }

  drain(
    budgetMs: number
  ): void {
    const deadline = budgetMs > 0 ? performance.now() + budgetMs : Infinity;
    for (const region of this.#dirty) {
      this.#dirty.delete(region);
      this.#build(region);
      if (performance.now() >= deadline) {
        break;
      }
    }
  }

  * meshes(): IterableIterator<PulledChunkMesh> {
    for (const { mesh } of this.#regions.values()) {
      if (mesh !== null) {
        yield mesh;
      }
    }
  }

  clear(): void {
    for (const region of this.#regions.values()) {
      this.#release(region);
    }
    this.#regions.clear();
    this.#membership.clear();
    this.#dirty.clear();
  }

  #build(
    region: Region
  ): void {
    const { key, origin } = region;
    const sources = [...region.sources.keys()];
    const faceCount = sources.reduce(
      (total, { geometry }) => total + geometry.faceCount,
      0
    );
    if (sources.length < 2 || faceCount > PULLED_MAX_FACES) {
      return;
    }

    const [{ material, castShadow, receiveShadow }] = sources;
    const geometry = PulledChunkGeometry.merge(sources.map((source) => {
      return {
        geometry: source.geometry,
        offset: source.position.clone().sub(origin)
      };
    }));
    const mesh = new PulledChunkMesh(geometry, material);
    mesh.name = `voxel_region_${key}`;
    mesh.userData.voxelChunk = mesh.name;
    mesh.position.copy(origin);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.raycast = () => undefined;
    this.#root.add(mesh);
    mesh.updateWorldMatrix(true, false);
    region.mesh = mesh;
    this.#sync(region);
    this.#version++;
  }

  #sync(
    region: Region
  ): void {
    const { mesh, sources } = region;
    const combined = mesh !== null &&
      [...sources.values()].every((entry) => entry.drawn);

    if (mesh !== null) {
      mesh.visible = combined;
    }
    for (const [source, entry] of sources) {
      source.visible = entry.drawn && !combined;
    }
  }

  #release(
    region: Region
  ): void {
    if (region.mesh === null) {
      return;
    }

    region.mesh.removeFromParent();
    region.mesh.geometry.dispose();
    region.mesh = null;
    this.#version++;
    this.#sync(region);
  }
}

export function regionOrigin(
  position: Readonly<VoxelCoord>,
  size: number,
  layout: GroupedLayout
): VoxelCoord {
  const edge = size * kRegionChunks;
  const [x, y, z] = [position.x, position.y, position.z].map((cell, axis) => {
    const shift = kShiftedAxes[layout][axis] * size;

    return (Math.floor((cell + shift) / edge) * edge) - shift;
  });

  return { x, y, z };
}
