// Import Internal Dependencies
import type { BlockRegistry } from "../../document/blocks/BlockRegistry.ts";
import type { BlockShapeRegistry } from "../../document/blocks/shape/BlockShapeRegistry.ts";
import type { BlendGroupList } from "../../document/materials/BlendGroupList.ts";
import type { BlocksetResolver } from "./variants/types.ts";
import type {
  MeshableLayerChunk,
  MeshableLayerVisibility,
  MeshableWorld,
  PulledMeshData
} from "./types.ts";
import type { ChunkGeometryKey } from "./ChunkGeometryKey.ts";
import { BlockVariantCache } from "./variants/BlockVariantCache.ts";
import { FaceTemplateTable } from "./pulling/FaceTemplateTable.ts";
import { FaceRangeRecords } from "./pulling/FaceRangeRecords.ts";
import { PulledFaceBuffer } from "./pulling/PulledFaceBuffer.ts";
import { PulledChunkGeometry } from "./pulling/PulledChunkGeometry.ts";
import { MeshBuildStats } from "./MeshBuildStats.ts";
import { ChunkMesher } from "./ChunkMesher.ts";
import { ChunkNeighbourhood } from "./neighbourhood/ChunkNeighbourhood.ts";
import type { VoxelLogger } from "../../VoxelLogger.ts";

// CONSTANTS
const kMaxWindowChunkSize = 64;

export interface VoxelMeshBuilderOptions {
  alphaTest?: number;
  world: MeshableWorld;
  blockRegistry: BlockRegistry;
  shapeRegistry: BlockShapeRegistry;
  atlases: BlocksetResolver;
  /**
   * Bakes per-vertex ambient occlusion into each face record.
   * @default false
   */
  ambientOcclusion?: boolean;
  faceTemplates?: FaceTemplateTable;
  faceRangeRecords?: FaceRangeRecords;
  blendGroups?: BlendGroupList;
  logger?: VoxelLogger;
  visibility?: MeshableLayerVisibility;
}

interface MeshSettings {
  ambientOcclusion: boolean;
}

export class VoxelMeshBuilder {
  readonly stats = new MeshBuildStats();
  readonly faceTemplates: FaceTemplateTable;

  #options: VoxelMeshBuilderOptions;
  #settings: MeshSettings;
  #skirts = false;
  #faceRangeRecords: FaceRangeRecords | null;
  #world: MeshableWorld;
  #visibility: MeshableLayerVisibility | undefined;
  #variants: BlockVariantCache;
  #mesher: ChunkMesher;
  #origin: [number, number, number] = [0, 0, 0];
  #buffers: (PulledFaceBuffer | undefined)[] = [];
  #resolveFaceBuffer = (slot: number, blended = false): PulledFaceBuffer => {
    const target = blended ? this.#variants.resolveBlendedSlot(slot) : slot;
    let buffer = this.#buffers[target];
    if (buffer === undefined) {
      buffer = new PulledFaceBuffer(
        this.faceTemplates,
        undefined,
        this.#variants.geometryKeyAt(target).blended
      );
      buffer.reset(...this.#origin);
      this.#buffers[target] = buffer;
    }

    return buffer;
  };
  #windows: Int32Array[] = [];
  #allocateVoxelWindow = (index: number): Int32Array | null => {
    const span = this.#world.chunkSize + 2;
    if (span - 2 > kMaxWindowChunkSize) {
      return null;
    }

    let window = this.#windows[index];
    if (window === undefined || window.length !== span * span * span) {
      window = new Int32Array(span * span * span);
      this.#windows[index] = window;
    }

    return window;
  };
  #occluders = new Int8Array(0);
  #coverage = new Uint8Array(0);

  constructor(
    options: VoxelMeshBuilderOptions
  ) {
    this.#options = options;
    this.#world = options.world;
    this.#visibility = options.visibility;
    this.faceTemplates = options.faceTemplates ?? new FaceTemplateTable();
    this.#faceRangeRecords = options.faceRangeRecords ?? null;
    this.#settings = {
      ambientOcclusion: options.ambientOcclusion ?? false
    };
    this.#variants = new BlockVariantCache({
      blockRegistry: options.blockRegistry,
      shapeRegistry: options.shapeRegistry,
      atlases: options.atlases,
      blendGroups: options.blendGroups,
      alphaTest: options.alphaTest,
      logger: options.logger,
      regions: this.faceTemplates.regions
    });
    this.#mesher = new ChunkMesher(this.#variants);
  }

  get ambientOcclusion(): boolean {
    return this.#settings.ambientOcclusion;
  }

  set ambientOcclusion(
    value: boolean
  ) {
    this.#settings.ambientOcclusion = value;
  }

  coarsen(
    world: MeshableWorld
  ): VoxelMeshBuilder {
    const builder = new VoxelMeshBuilder({
      ...this.#options,
      world,
      faceTemplates: this.faceTemplates,
      faceRangeRecords: this.#faceRanges(),
      blendGroups: undefined
    });
    builder.#settings = this.#settings;
    builder.#skirts = true;

    return builder;
  }

  buildChunkGeometries(
    members: readonly MeshableLayerChunk[]
  ): Map<ChunkGeometryKey, PulledChunkGeometry> {
    const result = new Map<ChunkGeometryKey, PulledChunkGeometry>();
    for (const [key, data] of this.buildChunkMeshData(members)) {
      result.set(key, this.createGeometry(data));
    }

    return result;
  }

  buildChunkMeshData(
    members: readonly MeshableLayerChunk[]
  ): Map<ChunkGeometryKey, PulledMeshData> {
    const result = new Map<ChunkGeometryKey, PulledMeshData>();
    const startedAt = performance.now();
    if (!this.#mesh(members)) {
      return result;
    }

    this.#buffers.forEach((buffer, slot) => {
      if (buffer === undefined || buffer.faceCount === 0) {
        return;
      }

      const data = buffer.toMeshData();
      this.#count(data);
      result.set(this.#variants.geometryKeyAt(slot), data);
    });
    this.stats.buildTimeMs = performance.now() - startedAt;

    return result;
  }

  writeRegions(
    blockId: number
  ): boolean {
    return this.#variants.writeRegions(blockId);
  }

  createGeometry(
    data: PulledMeshData
  ): PulledChunkGeometry {
    return PulledChunkGeometry.fromMeshData(
      data,
      this.faceTemplates,
      this.#faceRanges()
    );
  }

  #faceRanges(): FaceRangeRecords {
    this.#faceRangeRecords ??= new FaceRangeRecords();

    return this.#faceRangeRecords;
  }

  #mesh(
    members: readonly MeshableLayerChunk[]
  ): boolean {
    const { stats } = this;
    stats.reset();

    const drawn = members.filter(({ chunk }) => chunk.voxelCount > 0);
    if (drawn.length === 0) {
      return false;
    }
    this.#variants.refresh();

    const chunkSize = this.#world.chunkSize;
    const [{ layer, chunk }] = drawn;
    const worldOriginX = (chunk.cx * chunkSize) + layer.position.x;
    const worldOriginY = (chunk.cy * chunkSize) + layer.position.y;
    const worldOriginZ = (chunk.cz * chunkSize) + layer.position.z;

    const neighbourhood = new ChunkNeighbourhood({
      world: this.#world,
      variants: this.#variants,
      minWx: worldOriginX - 1,
      minWy: worldOriginY - 1,
      minWz: worldOriginZ - 1,
      allocateVoxelWindow: this.#allocateVoxelWindow,
      occluders: this.ambientOcclusion ? this.#allocateOccluderWindow(chunkSize) : null,
      coverage: this.#allocateCoverage(chunkSize),
      visibility: this.#visibility
    });

    this.#origin = [worldOriginX, worldOriginY, worldOriginZ];
    for (const buffer of this.#buffers) {
      buffer?.reset(...this.#origin);
    }

    for (const member of drawn) {
      neighbourhood.self = member.layer;
      this.#mesher.mesh({
        chunk: member.chunk,
        neighbourhood,
        worldOriginX,
        worldOriginY,
        worldOriginZ,
        stats,
        resolveFaceBuffer: this.#resolveFaceBuffer,
        ambientOcclusion: this.ambientOcclusion,
        skirts: this.#skirts
      });
    }

    return true;
  }

  #allocateOccluderWindow(
    chunkSize: number
  ): Int8Array | null {
    if (chunkSize > kMaxWindowChunkSize) {
      return null;
    }

    const span = chunkSize + 4;
    if (this.#occluders.length !== span * span * span) {
      this.#occluders = new Int8Array(span * span * span);
    }

    return this.#occluders;
  }

  #allocateCoverage(
    chunkSize: number
  ): Uint8Array | null {
    if (chunkSize > kMaxWindowChunkSize) {
      return null;
    }

    const span = chunkSize + 2;
    if (this.#coverage.length !== span * span * span) {
      this.#coverage = new Uint8Array(span * span * span);
    }

    return this.#coverage;
  }

  #count(
    data: PulledMeshData
  ): void {
    const { stats } = this;
    stats.vertices += data.vertexCount;
    stats.triangles += data.triangleCount;
    stats.geometries++;
    stats.bytesPerVertex = data.bytesPerVertex;
    stats.bytes += PulledChunkGeometry.byteLength(data);
  }
}
