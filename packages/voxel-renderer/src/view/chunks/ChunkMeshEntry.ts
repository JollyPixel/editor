// Import Internal Dependencies
import type { IterableLayerChunk } from "../../document/world/VoxelWorld.ts";
import type { VoxelCoord } from "../../document/world/types.ts";
import type {
  ChunkGeometryKey,
  PulledChunkMesh
} from "../meshing/index.ts";
import type { ChunkMeshTarget } from "./ChunkMeshLayout.ts";

export interface ChunkMeshEntryOptions {
  target: ChunkMeshTarget;
  origin: VoxelCoord;
  members: readonly IterableLayerChunk[];
  meshes: PulledChunkMesh[];
  geometryKeys: ChunkGeometryKey[];
  far: boolean;
}

export class ChunkMeshEntry {
  readonly target: ChunkMeshTarget;
  readonly origin: VoxelCoord;
  readonly members: readonly IterableLayerChunk[];
  meshes: PulledChunkMesh[];
  geometryKeys: ChunkGeometryKey[];
  visible = true;
  covered = false;
  far: boolean;

  constructor(
    options: ChunkMeshEntryOptions
  ) {
    this.target = options.target;
    this.origin = options.origin;
    this.members = options.members;
    this.meshes = options.meshes;
    this.geometryKeys = options.geometryKeys;
    this.far = options.far;
  }

  get drawn(): boolean {
    return this.visible && !this.covered;
  }
}
