// Import Internal Dependencies
import type { VoxelLayer } from "../../document/world/VoxelLayer.ts";
import type { VoxelWorld } from "../../document/world/VoxelWorld.ts";
import type {
  ChunkMeshWorkers,
  CompletedMesh
} from "../workers/ChunkMeshWorkers.ts";
import type {
  ChunkMeshLayout,
  ChunkMeshTarget
} from "./ChunkMeshLayout.ts";
import type { ChunkMeshStore } from "./ChunkMeshStore.ts";
import { ChunkRebuildQueue } from "./ChunkRebuildQueue.ts";
import type { ChunkViewport } from "./ChunkViewport.ts";
import { ChunkVisibility } from "./ChunkVisibility.ts";
import type { CoarseChunks } from "./CoarseChunks.ts";
import {
  chunkMeshTask,
  coarseMeshTask,
  type ChunkMeshTask,
  type PipelineMeshTask
} from "./meshTasks.ts";

export type PipelineMeshWorkers = ChunkMeshWorkers<PipelineMeshTask>;

export interface ChunkPipelineOptions {
  world: VoxelWorld;
  layout: ChunkMeshLayout;
  meshes: ChunkMeshStore;
  coarse: CoarseChunks;
  workers: PipelineMeshWorkers | null;
  budgetMs: number;
}

interface ChunkPipelineStep {
  budgetMs: number;
  offload: boolean;
  reclaim: boolean;
}

export class ChunkPipeline {
  #world: VoxelWorld;
  #layout: ChunkMeshLayout;
  #meshes: ChunkMeshStore;
  #coarse: CoarseChunks;
  #workers: PipelineMeshWorkers | null;
  #budgetMs: number;
  #queue = new ChunkRebuildQueue();
  #visibility: ChunkVisibility;
  #idleWaiters: Array<() => void> = [];
  #viewport: ChunkViewport | null = null;
  #scannedViewport: ChunkViewport | null = null;
  #scannedRevisions = new Map<VoxelLayer, number>();

  constructor(
    options: ChunkPipelineOptions
  ) {
    this.#world = options.world;
    this.#layout = options.layout;
    this.#meshes = options.meshes;
    this.#coarse = options.coarse;
    this.#workers = options.workers;
    this.#budgetMs = options.budgetMs;
    this.#visibility = new ChunkVisibility({
      meshes: this.#meshes,
      unload: (key, entry) => {
        this.#queue.cancel(key);
        this.#workers?.cancel(key);
        this.#meshes.unload(key);
        for (const { chunk } of entry.members) {
          chunk.dirty = true;
        }
      }
    });
  }

  get pendingRebuilds(): number {
    return this.#queue.size +
      (this.#workers?.pending ?? 0) +
      this.#meshes.regions.pending +
      this.#coarse.pending;
  }

  get #offloads(): boolean {
    return this.#workers !== null && !this.#workers.broken;
  }

  tick(
    viewport: ChunkViewport
  ): void {
    this.#step(viewport, {
      budgetMs: this.#budgetMs,
      offload: this.#offloads,
      reclaim: false
    });
  }

  flush(
    viewport: ChunkViewport
  ): void {
    this.#step(viewport, {
      budgetMs: 0,
      offload: false,
      reclaim: true
    });
  }

  rebuildAll(
    viewport: ChunkViewport
  ): void {
    this.#queue.clear();
    this.#reclaimWorkers();
    this.#world.markAllDirty();
    if (!this.#offloads) {
      this.flush(viewport);
    }
  }

  refill(): void {
    const viewport = this.#viewport;
    if (viewport === null || !this.#offloads) {
      return;
    }

    this.#queue.drain(
      this.#budgetMs,
      (target) => this.#rebuild(target, viewport, true)
    );
    this.#drainCoarse(this.#budgetMs, true);
  }

  whenIdle(
    viewport: ChunkViewport
  ): Promise<void> {
    if (this.#isIdle(viewport)) {
      return Promise.resolve();
    }

    const { promise, resolve } = Promise.withResolvers<void>();
    this.#idleWaiters.push(resolve);

    return promise;
  }

  clear(): void {
    this.#reclaimWorkers();
    this.#coarse.clear();
    this.#meshes.clear();
    this.#visibility.reset();
    this.#scannedViewport = null;
  }

  dispose(): void {
    this.#queue.clear();
    this.clear();
    this.#workers?.dispose();
  }

  #step(
    viewport: ChunkViewport,
    step: ChunkPipelineStep
  ): void {
    this.#viewport = viewport;
    this.#visibility.update(viewport);
    this.#installCompleted(viewport);
    if (step.reclaim) {
      for (const target of this.#reclaimWorkers()) {
        this.#queue.push(target);
      }
    }
    this.#enqueueDirtyChunks(viewport);
    this.#queue.drain(
      step.budgetMs,
      (target) => this.#rebuild(target, viewport, step.offload)
    );
    this.#coarse.update(viewport);
    this.#drainCoarse(step.budgetMs, step.offload);
    if (this.#queue.size === 0) {
      this.#meshes.regions.drain(step.budgetMs);
    }
    this.#settleIdleWaiters(viewport);
  }

  #reclaimWorkers(): ChunkMeshTarget[] {
    const targets: ChunkMeshTarget[] = [];
    for (const task of this.#workers?.reclaim() ?? []) {
      switch (task.kind) {
        case "chunk":
          targets.push(task.plan.target);
          break;
        case "coarse":
          this.#coarse.retry(task.node);
          break;
        default:
          task satisfies never;
      }
    }

    return targets;
  }

  #drainCoarse(
    budgetMs: number,
    offload: boolean
  ): void {
    if (this.#queue.size > 0) {
      return;
    }

    const deadline = budgetMs > 0 ? performance.now() + budgetMs : Infinity;
    const layers = this.#world.layers();
    for (const node of this.#coarse.nextBuilds()) {
      if (performance.now() >= deadline || !this.#hasRoom(offload)) {
        return;
      }

      this.#coarse.startBuild(node);
      this.#build(coarseMeshTask(node, layers), offload);
    }
  }

  #hasRoom(
    offload: boolean
  ): boolean {
    return !offload || this.#workers === null || this.#workers.hasCapacity;
  }

  #build(
    task: PipelineMeshTask,
    offload: boolean
  ): void {
    if (offload && this.#workers?.dispatch(task)) {
      return;
    }

    switch (task.kind) {
      case "chunk":
        this.#meshes.build(task.plan);
        break;
      case "coarse":
        this.#coarse.build(task.node);
        break;
      default:
        task satisfies never;
    }
  }

  #installCompleted(
    viewport: ChunkViewport
  ): void {
    for (const completed of this.#workers?.takeCompleted() ?? []) {
      const { task } = completed;
      switch (task.kind) {
        case "chunk":
          this.#installChunk(task, completed, viewport);
          break;
        case "coarse":
          if (completed.status === "built") {
            this.#coarse.install(task.node, completed.geometries);
          }
          else {
            this.#coarse.retry(task.node);
          }
          break;
        default:
          task satisfies never;
      }
    }
  }

  #installChunk(
    task: ChunkMeshTask,
    completed: CompletedMesh<PipelineMeshTask>,
    viewport: ChunkViewport
  ): void {
    switch (completed.status) {
      case "built":
        this.#meshes.install(task.plan, completed.geometries, completed.stats);
        break;
      case "failed":
        this.#meshes.rebuild(task.plan.target, viewport);
        break;
      case "stale":
        for (const { chunk } of task.plan.members) {
          chunk.dirty = true;
        }
        break;
      default:
        completed satisfies never;
    }
  }

  #isIdle(
    viewport: ChunkViewport
  ): boolean {
    if (this.pendingRebuilds > 0) {
      return false;
    }

    for (const layer of this.#world.layers()) {
      for (const chunk of layer.dirtyChunks()) {
        if (viewport.contains(this.#layout.chunkWorldOrigin(layer, chunk), false)) {
          return false;
        }
      }
    }

    return true;
  }

  #settleIdleWaiters(
    viewport: ChunkViewport
  ): void {
    if (this.#idleWaiters.length === 0 || !this.#isIdle(viewport)) {
      return;
    }

    for (const resolve of this.#idleWaiters.splice(0)) {
      resolve();
    }
  }

  #enqueueDirtyChunks(
    viewport: ChunkViewport
  ): void {
    let grew = false;

    for (const { chunk } of this.#world.drainDetachedChunks()) {
      const placed = this.#meshes.targetContaining(chunk);
      if (placed !== undefined) {
        this.#coarse.markChunkDirty(placed.origin);
        grew = this.#retire(placed) || grew;
      }
    }

    if (this.#dirtyChunksChangedSinceScan(viewport)) {
      grew = this.#enqueueAdmittedDirtyChunks(viewport) || grew;
    }

    if (viewport.focus === null) {
      return;
    }

    if (grew || this.#queue.focusMovedSinceSort(viewport)) {
      this.#queue.sortBy(viewport);
    }
  }

  #dirtyChunksChangedSinceScan(
    viewport: ChunkViewport
  ): boolean {
    if (
      this.#scannedViewport === null ||
      viewport.differsFrom(this.#scannedViewport)
    ) {
      return true;
    }

    const layers = this.#world.layers();

    return layers.length !== this.#scannedRevisions.size ||
      layers.some(
        (layer) => this.#scannedRevisions.get(layer) !== layer.dirtyRevision
      );
  }

  #enqueueAdmittedDirtyChunks(
    viewport: ChunkViewport
  ): boolean {
    let grew = false;

    for (const { layer, chunk } of this.#world.dirtyChunks()) {
      const origin = this.#layout.chunkWorldOrigin(layer, chunk);
      if (!viewport.contains(origin, false)) {
        continue;
      }

      chunk.dirty = false;
      this.#coarse.markChunkDirty(origin);
      const target = this.#layout.resolveTarget(layer, chunk);
      const placed = this.#meshes.targetContaining(chunk);
      if (placed !== undefined && placed.key !== target?.key) {
        grew = this.#retire(placed) || grew;
      }
      if (target !== null) {
        grew = this.#queue.push(target) || grew;
      }
    }

    this.#scannedViewport = viewport;
    this.#scannedRevisions.clear();
    for (const layer of this.#world.layers()) {
      this.#scannedRevisions.set(layer, layer.dirtyRevision);
    }

    return grew;
  }

  #rebuild(
    target: ChunkMeshTarget,
    viewport: ChunkViewport,
    offload: boolean
  ): boolean {
    if (!viewport.contains(target.origin, false)) {
      const members = this.#layout.collectMembers(target);
      if (members.length > 0) {
        for (const { chunk } of members) {
          chunk.dirty = true;
        }

        return true;
      }
    }

    if (!this.#hasRoom(offload)) {
      return false;
    }

    const plan = this.#meshes.plan(target, viewport);
    if (plan !== null) {
      this.#build(chunkMeshTask(plan, this.#world.chunkSize), offload);
    }

    return true;
  }

  #retire(
    target: ChunkMeshTarget
  ): boolean {
    if (target.kind === "cell") {
      return this.#queue.push(target);
    }

    this.#queue.cancel(target.key);
    this.#workers?.cancel(target.key);
    this.#meshes.remove(target.key);

    return false;
  }
}
