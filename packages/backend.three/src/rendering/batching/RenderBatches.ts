// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type {
  MetricDefinition,
  MetricSource
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  batchKey,
  type BatchableMesh
} from "./batchKey.ts";
import { BatchEntry } from "./BatchEntry.ts";
import { MeshBatch } from "./MeshBatch.ts";

export interface RenderBatchesOptions {
  /**
   * Objects a scan of a tracked object never enters, such as nested actors.
   */
  stopAt: (object: THREE.Object3D) => boolean;
}

interface TrackedObject {
  readonly root: THREE.Object3D;
  readonly entries: Map<BatchableMesh, BatchEntry>;
  readonly watched: Set<THREE.Object3D>;
  dirty: boolean;
}

export class RenderBatches implements MetricSource {
  readonly root = new THREE.Group();
  readonly metrics: readonly MetricDefinition[];

  #scene: THREE.Object3D;
  #stopAt: (object: THREE.Object3D) => boolean;
  #tracked = new Map<THREE.Object3D, TrackedObject>();
  #watchers = new Map<THREE.Object3D, TrackedObject>();
  #batches = new Map<string, MeshBatch>();

  readonly #onChildrenChange = (
    event: { target: THREE.Object3D; }
  ): void => {
    const tracked = this.#watchers.get(event.target);
    if (tracked !== undefined) {
      tracked.dirty = true;
    }
  };

  constructor(
    scene: THREE.Object3D,
    options: RenderBatchesOptions
  ) {
    this.#scene = scene;
    this.#stopAt = options.stopAt;
    this.root.name = "render-batches";
    this.root.matrixAutoUpdate = false;

    this.metrics = [
      {
        id: "batches",
        label: "Batches",
        unit: "count",
        group: "Draw",
        view: "value",
        tile: false,
        sample: () => this.batchCount
      },
      {
        id: "batchedMeshes",
        label: "Batched meshes",
        unit: "count",
        group: "Draw",
        view: "value",
        tile: false,
        sample: () => this.batchedCount
      }
    ];
  }

  get batchCount(): number {
    let count = 0;
    for (const batch of this.#batches.values()) {
      count += batch.mesh === null ? 0 : 1;
    }

    return count;
  }

  get batchedCount(): number {
    let count = 0;
    for (const batch of this.#batches.values()) {
      count += batch.batchedCount;
    }

    return count;
  }

  track(
    object: THREE.Object3D
  ): void {
    if (!this.#tracked.has(object)) {
      this.#tracked.set(object, {
        root: object,
        entries: new Map(),
        watched: new Set(),
        dirty: true
      });
    }
  }

  untrack(
    object: THREE.Object3D
  ): void {
    const tracked = this.#tracked.get(object);
    if (tracked === undefined) {
      return;
    }

    this.#unwatch(tracked);
    for (const [mesh, entry] of tracked.entries) {
      this.#leave(tracked, mesh, entry);
    }
    this.#tracked.delete(object);
  }

  sync(): void {
    for (const tracked of this.#tracked.values()) {
      if (tracked.dirty) {
        tracked.dirty = false;
        this.#scan(tracked);
      }
      for (const [mesh, entry] of tracked.entries) {
        if (entry.stale) {
          this.#leave(tracked, mesh, entry);
          this.#enter(tracked, mesh, batchKey(mesh));
        }
      }
    }

    for (const [key, batch] of this.#batches) {
      batch.sync(this.root, this.#scene);
      if (batch.entries.size === 0) {
        batch.dispose();
        this.#batches.delete(key);
      }
    }

    if (this.root.children.length === 0) {
      this.root.removeFromParent();
    }
    else if (this.root.parent !== this.#scene) {
      this.#scene.add(this.root);
    }
  }

  showSources(): void {
    this.root.removeFromParent();
    for (const batch of this.#batches.values()) {
      for (const entry of batch.entries) {
        entry.showSource();
      }
    }
  }

  dispose(): void {
    for (const object of [...this.#tracked.keys()]) {
      this.untrack(object);
    }
    for (const batch of this.#batches.values()) {
      batch.dispose();
    }
    this.#batches.clear();
    this.root.removeFromParent();
  }

  #scan(
    tracked: TrackedObject
  ): void {
    this.#unwatch(tracked);
    const found = new Map<BatchableMesh, string>();
    this.#collect(tracked, tracked.root, found);

    for (const [mesh, entry] of tracked.entries) {
      if (!found.has(mesh)) {
        this.#leave(tracked, mesh, entry);
      }
    }
    for (const [mesh, key] of found) {
      if (!tracked.entries.has(mesh)) {
        this.#enter(tracked, mesh, key);
      }
    }
  }

  #collect(
    tracked: TrackedObject,
    object: THREE.Object3D,
    found: Map<BatchableMesh, string>
  ): void {
    this.#watch(tracked, object);
    for (const child of object.children) {
      if (this.#stopAt(child)) {
        continue;
      }
      const key = child.children.length === 0 ? batchKey(child) : null;
      if (key !== null) {
        found.set(child as BatchableMesh, key);
      }
      this.#collect(tracked, child, found);
    }
  }

  #watch(
    tracked: TrackedObject,
    object: THREE.Object3D
  ): void {
    tracked.watched.add(object);
    this.#watchers.set(object, tracked);
    object.addEventListener("childadded", this.#onChildrenChange);
    object.addEventListener("childremoved", this.#onChildrenChange);
  }

  #unwatch(
    tracked: TrackedObject
  ): void {
    for (const object of tracked.watched) {
      if (this.#watchers.get(object) === tracked) {
        this.#watchers.delete(object);
        object.removeEventListener("childadded", this.#onChildrenChange);
        object.removeEventListener("childremoved", this.#onChildrenChange);
      }
    }
    tracked.watched.clear();
  }

  #enter(
    tracked: TrackedObject,
    mesh: BatchableMesh,
    key: string | null
  ): void {
    if (key === null) {
      return;
    }

    const entry = new BatchEntry(mesh, key);
    tracked.entries.set(mesh, entry);
    let batch = this.#batches.get(key);
    if (batch === undefined) {
      batch = new MeshBatch();
      this.#batches.set(key, batch);
    }
    batch.add(entry);
  }

  #leave(
    tracked: TrackedObject,
    mesh: BatchableMesh,
    entry: BatchEntry
  ): void {
    this.#batches.get(entry.key)?.remove(entry);
    tracked.entries.delete(mesh);
  }
}
