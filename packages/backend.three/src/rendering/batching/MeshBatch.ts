// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { BatchEntry } from "./BatchEntry.ts";

interface GeometrySize {
  vertexCount: number;
  indexCount: number;
}

// CONSTANTS
const kMinimumEntries = 2;
const kHeadroom = 1.5;

export class MeshBatch {
  readonly entries = new Set<BatchEntry>();

  #mesh: THREE.BatchedMesh | null = null;
  #geometries = new Map<THREE.BufferGeometry, number>();
  #pending = new Set<BatchEntry>();

  get mesh(): THREE.BatchedMesh | null {
    return this.#mesh;
  }

  get batchedCount(): number {
    return this.#mesh === null ? 0 : this.entries.size;
  }

  add(
    entry: BatchEntry
  ): void {
    this.entries.add(entry);
    this.#pending.add(entry);
  }

  remove(
    entry: BatchEntry
  ): void {
    if (!this.entries.delete(entry)) {
      return;
    }
    this.#pending.delete(entry);
    if (entry.batched) {
      this.#mesh?.deleteInstance(entry.instanceId);
      entry.restore();
    }
  }

  sync(
    container: THREE.Object3D,
    scene: THREE.Object3D
  ): void {
    this.#place(container);

    const mesh = this.#mesh;
    if (mesh !== null) {
      for (const entry of this.entries) {
        entry.write(mesh, scene);
      }
    }
  }

  dispose(): void {
    this.#release();
    this.entries.clear();
  }

  #place(
    container: THREE.Object3D
  ): void {
    if (this.entries.size < kMinimumEntries) {
      this.#release();

      return;
    }
    if (this.#mesh !== null && this.#pending.size === 0) {
      return;
    }
    if (this.#mesh === null || !this.#fits(this.#mesh)) {
      this.#rebuild(container);

      return;
    }
    for (const entry of this.#pending) {
      entry.hide(this.#mesh.addInstance(this.#geometryId(this.#mesh, entry.geometry)));
    }
    this.#pending.clear();
  }

  #fits(
    mesh: THREE.BatchedMesh
  ): boolean {
    const { vertexCount, indexCount } = measureGeometries(
      newGeometries(this.#pending, this.#geometries)
    );

    return mesh.instanceCount + this.#pending.size <= mesh.maxInstanceCount &&
      vertexCount <= mesh.unusedVertexCount &&
      indexCount <= mesh.unusedIndexCount;
  }

  #geometryId(
    mesh: THREE.BatchedMesh,
    geometry: THREE.BufferGeometry
  ): number {
    let id = this.#geometries.get(geometry);
    if (id === undefined) {
      id = mesh.addGeometry(geometry);
      this.#geometries.set(geometry, id);
    }

    return id;
  }

  #rebuild(
    container: THREE.Object3D
  ): void {
    this.#release();

    const entries = [...this.entries];
    const { vertexCount, indexCount } = measureGeometries(newGeometries(entries, this.#geometries));
    const [first] = entries;
    const { material, mesh: source } = first!;
    const mesh = new THREE.BatchedMesh(
      Math.ceil(entries.length * kHeadroom),
      Math.ceil(vertexCount * kHeadroom),
      Math.max(Math.ceil(indexCount * kHeadroom), 1),
      material
    );
    mesh.name = "batch";
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.perObjectFrustumCulled = true;
    mesh.sortObjects = material.transparent;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.layers.mask = source.layers.mask;
    mesh.renderOrder = source.renderOrder;

    for (const { geometry } of entries) {
      this.#geometryId(mesh, geometry);
    }
    const geometryId = (entry: BatchEntry): number => this.#geometries.get(entry.geometry)!;
    entries.sort((left, right) => geometryId(left) - geometryId(right));
    for (const entry of entries) {
      entry.hide(mesh.addInstance(geometryId(entry)));
    }

    container.add(mesh);
    this.#mesh = mesh;
    this.#pending.clear();
  }

  #release(): void {
    if (this.#mesh === null) {
      return;
    }

    this.#mesh.removeFromParent();
    this.#mesh.dispose();
    this.#mesh = null;
    this.#geometries.clear();
    for (const entry of this.entries) {
      entry.restore();
    }
  }
}

function newGeometries(
  entries: Iterable<BatchEntry>,
  known: ReadonlyMap<THREE.BufferGeometry, number>
): Set<THREE.BufferGeometry> {
  const geometries = new Set<THREE.BufferGeometry>();
  for (const { geometry } of entries) {
    if (!known.has(geometry)) {
      geometries.add(geometry);
    }
  }

  return geometries;
}

function measureGeometries(
  geometries: Iterable<THREE.BufferGeometry>
): GeometrySize {
  let vertexCount = 0;
  let indexCount = 0;
  for (const geometry of geometries) {
    vertexCount += geometry.getAttribute("position").count;
    indexCount += geometry.index?.count ?? 0;
  }

  return {
    vertexCount,
    indexCount
  };
}
