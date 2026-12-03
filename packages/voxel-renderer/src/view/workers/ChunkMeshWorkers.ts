// Import Internal Dependencies
import { BlockSurface } from "../../document/blocks/BlockSurface.ts";
import {
  ChunkGeometryKey,
  MeshBuildStats,
  PULLED_TEMPLATE_BITS,
  PulledChunkGeometry,
  type PulledMeshData,
  type VoxelMeshBuilder
} from "../meshing/index.ts";
import {
  captureMeshDefinitions,
  meshDefinitionsVersion,
  type MeshDefinitionSources
} from "./MeshDefinitions.ts";
import type {
  MeshBuildFailure,
  MeshBuildRequest,
  MeshBuildResponse,
  MeshWorkerChunk,
  MeshWorkerLayer,
  MeshWorkerPort,
  MeshWorkerResponse
} from "./protocol.ts";
import type { VoxelLogger } from "../../VoxelLogger.ts";
import type { VoxelChunk } from "../../document/world/storage/VoxelChunk.ts";
import type { VoxelLayer } from "../../document/world/VoxelLayer.ts";
import type { VoxelWorld } from "../../document/world/VoxelWorld.ts";
import type { VoxelCoord } from "../../document/world/types.ts";
import {
  AUTHORED_LAYER_VISIBILITY,
  type MeshableLayerVisibility
} from "../meshing/types.ts";

// CONSTANTS
const kJobsPerWorker = 12;
const kTemplateMask = (1 << PULLED_TEMPLATE_BITS) - 1;

export interface MeshWorkerOptions {
  createWorker: () => MeshWorkerPort;
  count?: number;
}

export interface ChunkMeshWorkersContext {
  world: VoxelWorld;
  meshBuilder: VoxelMeshBuilder;
  definitions: MeshDefinitionSources;
  logger: VoxelLogger;
  onCapacity?: () => void;
  visibility?: MeshableLayerVisibility;
}

export type ChunkMeshWorkersOptions = MeshWorkerOptions & ChunkMeshWorkersContext;

export interface MeshRegion {
  origin: Readonly<VoxelCoord>;
  extent: number;
  border: number;
}

export interface MeshTaskMember {
  layer: VoxelLayer;
  cx: number;
  cy: number;
  cz: number;
}

export interface MeshTask {
  key: string;
  level: number;
  region: MeshRegion;
  members: readonly MeshTaskMember[];
}

export interface BuiltMesh<TTask extends MeshTask> {
  status: "built";
  task: TTask;
  geometries: Map<ChunkGeometryKey, PulledChunkGeometry>;
  stats: MeshBuildStats;
}

export interface UnbuiltMesh<TTask extends MeshTask> {
  status: "failed" | "stale";
  task: TTask;
}

export type CompletedMesh<TTask extends MeshTask> =
  | BuiltMesh<TTask>
  | UnbuiltMesh<TTask>;

interface MeshWorkerSlot {
  port: MeshWorkerPort;
  running: number;
  templateIds: number[];
}

interface MeshJob<TTask extends MeshTask> {
  id: number;
  task: TTask;
  slot: MeshWorkerSlot;
  definitionsVersion: string;
  chunks: VoxelChunk[];
  revisions: number[];
  response: MeshBuildResponse | MeshBuildFailure | null;
}

export function sharedMemoryAvailable(): boolean {
  return typeof SharedArrayBuffer === "function" &&
    globalThis.crossOriginIsolated !== false;
}

export class ChunkMeshWorkers<TTask extends MeshTask = MeshTask> {
  #options: ChunkMeshWorkersOptions;
  #slots: MeshWorkerSlot[] = [];
  #running = new Map<number, MeshJob<TTask>>();
  #latest = new Map<string, MeshJob<TTask>>();
  #settled: MeshJob<TTask>[] = [];
  #nextId = 1;
  #definitionsVersion: string | null = null;
  #broken = false;
  #reported = new Set<string>();

  static create<TTask extends MeshTask>(
    options: MeshWorkerOptions | undefined,
    context: ChunkMeshWorkersContext
  ): ChunkMeshWorkers<TTask> | null {
    if (options === undefined) {
      return null;
    }
    if (!sharedMemoryAvailable()) {
      context.logger.warn(
        "Mesh workers need SharedArrayBuffer (a cross-origin isolated page); " +
        "meshing stays on the main thread."
      );

      return null;
    }

    return new ChunkMeshWorkers<TTask>({
      ...options,
      ...context
    });
  }

  constructor(
    options: ChunkMeshWorkersOptions
  ) {
    this.#options = options;
  }

  get broken(): boolean {
    return this.#broken;
  }

  get pending(): number {
    return this.#latest.size;
  }

  get hasCapacity(): boolean {
    if (this.#broken) {
      return false;
    }

    return this.#slots.length === 0 ||
      this.#slots.some((slot) => slot.running < kJobsPerWorker);
  }

  dispatch(
    task: TTask
  ): boolean {
    this.#spawn();
    const slot = this.#idleSlot();
    if (slot === undefined) {
      return false;
    }
    const job: MeshJob<TTask> = {
      id: this.#nextId++,
      task,
      slot,
      definitionsVersion: this.#syncDefinitions(),
      chunks: [],
      revisions: [],
      response: null
    };
    const request = this.#request(job);
    slot.running++;
    this.#running.set(job.id, job);
    this.#latest.set(task.key, job);
    slot.port.postMessage(request);

    return true;
  }

  cancel(
    key: string
  ): void {
    this.#latest.delete(key);
  }

  reclaim(): TTask[] {
    const tasks = [...this.#latest.values()].map((job) => job.task);
    this.#latest.clear();
    this.#settled = [];

    return tasks;
  }

  takeCompleted(): CompletedMesh<TTask>[] {
    const completed: CompletedMesh<TTask>[] = [];
    for (const job of this.#settled.splice(0)) {
      const { task, response } = job;
      if (this.#latest.get(task.key) !== job) {
        continue;
      }
      this.#latest.delete(task.key);

      if (response === null || response.type === "failed") {
        completed.push({ status: "failed", task });
      }
      else if (this.#isStale(job)) {
        completed.push({ status: "stale", task });
      }
      else {
        completed.push(this.#built(job, response));
      }
    }

    return completed;
  }

  dispose(): void {
    for (const { port } of this.#slots) {
      port.terminate();
    }
    this.#slots = [];
    this.#running.clear();
    this.#latest.clear();
    this.#settled = [];
  }

  #spawn(): void {
    if (this.#slots.length > 0) {
      return;
    }

    const { createWorker, count = defaultWorkerCount() } = this.#options;
    try {
      for (let index = 0; index < Math.max(1, count); index++) {
        const port = createWorker();
        const slot: MeshWorkerSlot = {
          port,
          running: 0,
          templateIds: []
        };
        port.addEventListener("message", ({ data }) => this.#receive(slot, data));
        port.addEventListener("error", (event) => this.#fail(describeError(event)));
        this.#slots.push(slot);
      }
    }
    catch (error) {
      this.#fail(error instanceof Error ? error.message : String(error));
    }
  }

  #idleSlot(): MeshWorkerSlot | undefined {
    let idle: MeshWorkerSlot | undefined;
    for (const slot of this.#slots) {
      if (
        slot.running < kJobsPerWorker &&
        (idle === undefined || slot.running < idle.running)
      ) {
        idle = slot;
      }
    }

    return idle;
  }

  #syncDefinitions(): string {
    const { definitions, meshBuilder } = this.#options;
    const version = meshDefinitionsVersion(definitions);
    if (version === this.#definitionsVersion) {
      return version;
    }

    this.#definitionsVersion = version;
    for (const block of definitions.blockRegistry) {
      meshBuilder.writeRegions(block.id);
    }
    const request = {
      type: "definitions" as const,
      definitions: captureMeshDefinitions(
        definitions,
        meshBuilder.faceTemplates.regions.assignments()
      )
    };
    for (const slot of this.#slots) {
      slot.templateIds = [];
      slot.port.postMessage(request);
    }

    return version;
  }

  #request(
    job: MeshJob<TTask>
  ): MeshBuildRequest {
    const {
      world,
      meshBuilder,
      visibility = AUTHORED_LAYER_VISIBILITY
    } = this.#options;
    const { task } = job;
    const layers: MeshWorkerLayer[] = [];
    const indices = new Map<VoxelLayer, number>();

    for (const layer of world.layers()) {
      const chunks = visibility.isVisible(layer) ?
        this.#shareRegion(job, layer, task.region) :
        [];
      if (chunks.length === 0) {
        continue;
      }

      const { position } = layer;
      indices.set(layer, layers.length);
      layers.push({
        compositing: layer.compositing,
        position: {
          x: position.x,
          y: position.y,
          z: position.z
        },
        chunks
      });
    }

    return {
      type: "build",
      id: job.id,
      chunkSize: world.chunkSize,
      level: task.level,
      ambientOcclusion: meshBuilder.ambientOcclusion,
      layers,
      members: task.members.map(({ layer, cx, cy, cz }) => {
        return {
          layer: indices.get(layer) ?? -1,
          cx,
          cy,
          cz
        };
      })
    };
  }

  #shareRegion(
    job: MeshJob<TTask>,
    layer: VoxelLayer,
    region: MeshRegion
  ): MeshWorkerChunk[] {
    const shift = Math.log2(this.#options.world.chunkSize);
    const { origin, extent, border } = region;
    const { position } = layer;
    function chunkRange(
      axis: "x" | "y" | "z"
    ): [number, number] {
      const start = origin[axis] - position[axis] - border;

      return [start >> shift, (start + extent + (border * 2) - 1) >> shift];
    }

    const [minCx, maxCx] = chunkRange("x");
    const [minCy, maxCy] = chunkRange("y");
    const [minCz, maxCz] = chunkRange("z");
    const chunks: MeshWorkerChunk[] = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const chunk = layer.chunkAt(cx, cy, cz);
          if (chunk !== undefined) {
            chunks.push(this.#share(job, chunk));
          }
        }
      }
    }

    return chunks;
  }

  #share(
    job: MeshJob<TTask>,
    chunk: VoxelChunk
  ): MeshWorkerChunk {
    chunk.share();
    job.chunks.push(chunk);
    job.revisions.push(chunk.revision);

    const { store, partners } = chunk;
    const shared: MeshWorkerChunk = {
      cx: chunk.cx,
      cy: chunk.cy,
      cz: chunk.cz,
      keys: store.keys,
      values: store.values,
      count: store.size
    };
    if (partners !== null && partners.size > 0) {
      shared.partners = {
        keys: partners.keys,
        values: partners.values,
        count: partners.size
      };
    }

    return shared;
  }

  #receive(
    slot: MeshWorkerSlot,
    response: MeshWorkerResponse
  ): void {
    if (response.type === "log") {
      this.#log(response.level, response.message, response.meta);

      return;
    }

    const job = this.#running.get(response.id);
    if (job === undefined) {
      return;
    }

    this.#running.delete(response.id);
    slot.running--;
    job.response = response;
    if (response.type === "failed") {
      this.#log("error", `Mesh worker failed: ${response.message}`);
    }
    else if (job.definitionsVersion === this.#definitionsVersion) {
      const { faceTemplates } = this.#options.meshBuilder;
      for (const template of response.templates) {
        slot.templateIds.push(faceTemplates.internFace(template));
      }
    }
    if (this.#latest.get(job.task.key) === job) {
      this.#settled.push(job);
    }
    this.#options.onCapacity?.();
  }

  #fail(
    message: string
  ): void {
    if (this.#broken) {
      return;
    }

    this.#broken = true;
    this.#options.logger.error(
      `Mesh worker crashed; meshing falls back to the main thread: ${message}`
    );
    for (const job of this.#running.values()) {
      job.slot.running--;
      if (this.#latest.get(job.task.key) === job) {
        this.#settled.push(job);
      }
    }
    this.#running.clear();
    for (const { port } of this.#slots) {
      port.terminate();
    }
  }

  #isStale(
    job: MeshJob<TTask>
  ): boolean {
    const { chunks, revisions, definitionsVersion } = job;

    return definitionsVersion !== meshDefinitionsVersion(this.#options.definitions) ||
      chunks.some((chunk, index) => chunk.revision !== revisions[index]);
  }

  #built(
    job: MeshJob<TTask>,
    response: MeshBuildResponse
  ): BuiltMesh<TTask> {
    const { meshBuilder } = this.#options;
    const geometries = new Map<ChunkGeometryKey, PulledChunkGeometry>();
    for (const { blocksetId, surface, blended, data } of response.geometries) {
      remapTemplates(data, job.slot.templateIds);
      geometries.set(
        new ChunkGeometryKey(blocksetId, new BlockSurface(surface), blended),
        meshBuilder.createGeometry(data)
      );
    }

    const stats = new MeshBuildStats();
    stats.copyFrom(response.stats);

    return {
      status: "built",
      task: job.task,
      geometries,
      stats
    };
  }

  #log(
    level: "warn" | "error",
    message: string,
    meta?: Record<string, unknown>
  ): void {
    if (this.#reported.has(message)) {
      return;
    }

    this.#reported.add(message);
    this.#options.logger[level](message, meta);
  }
}

function defaultWorkerCount(): number {
  const cores = globalThis.navigator?.hardwareConcurrency ?? 2;

  return Math.max(1, cores - 1);
}

function describeError(
  event: Event
): string {
  return "message" in event && typeof event.message === "string" ?
    event.message :
    event.type;
}

function remapTemplates(
  data: PulledMeshData,
  templateIds: readonly number[]
): void {
  const { words, faceCount } = data;
  const faceWords = PulledChunkGeometry.faceWordCount(data);
  for (let face = 0; face < faceCount; face++) {
    const index = (face * faceWords) + 1;
    const packed = words[index];
    words[index] = (
      (packed & ~kTemplateMask) | templateIds[packed & kTemplateMask]
    ) >>> 0;
  }
}
