// Import Internal Dependencies
import type { BlockVariantCache } from "./variants/BlockVariantCache.ts";
import type { MeshableChunk } from "./types.ts";
import type { MeshBuildStats } from "./MeshBuildStats.ts";
import {
  COVERAGE_EMPTY,
  type ChunkNeighbourhood
} from "./neighbourhood/ChunkNeighbourhood.ts";
import type { PulledFaceBuffer } from "./pulling/PulledFaceBuffer.ts";
import { FaceEmitter } from "./FaceEmitter.ts";
import {
  voxelBlockId,
  voxelTransform
} from "../../document/world/storage/packedVoxel.ts";
import { isMergedVoxel } from "../../document/world/storage/mergedVoxel.ts";
import {
  FACE_OFFSETS,
  FACE_OPPOSITE
} from "../../document/geometry/faceDirection.ts";

export interface ChunkMeshPass {
  chunk: MeshableChunk;
  neighbourhood: ChunkNeighbourhood;
  worldOriginX: number;
  worldOriginY: number;
  worldOriginZ: number;
  stats: MeshBuildStats;
  resolveFaceBuffer: (slot: number, blended?: boolean) => PulledFaceBuffer;
  ambientOcclusion: boolean;
  skirts: boolean;
}

export class ChunkMesher {
  #variants: BlockVariantCache;

  constructor(
    variants: BlockVariantCache
  ) {
    this.#variants = variants;
  }

  mesh(
    pass: ChunkMeshPass
  ): void {
    const {
      chunk,
      neighbourhood,
      worldOriginX,
      worldOriginY,
      worldOriginZ,
      stats
    } = pass;
    const { shift, mask } = chunk;
    const shiftZ = shift * 2;
    const { keys, values, capacity } = chunk.store;
    const faces = new FaceEmitter(pass);
    const coverage = neighbourhood.coverage;
    const span = neighbourhood.coverageSpan;
    const steps = FACE_OFFSETS.map(([x, y, z]) => x + (span * (y + (span * z))));

    for (let slot = 0; slot < capacity; slot++) {
      const linearIdx = keys[slot];
      if (linearIdx < 0) {
        continue;
      }

      const wx = worldOriginX + (linearIdx & mask);
      const wy = worldOriginY + ((linearIdx >> shift) & mask);
      const wz = worldOriginZ + (linearIdx >> shiftZ);

      stats.voxels++;
      if (!neighbourhood.winsCompositing(wx, wy, wz)) {
        stats.hiddenVoxels++;
        continue;
      }

      const packed = values[slot];
      if (isMergedVoxel(packed)) {
        const merged = this.#variants.resolveMerged(
          packed,
          chunk.partnerAt(
            linearIdx & mask,
            (linearIdx >> shift) & mask,
            linearIdx >> shiftZ
          )
        );
        for (const part of merged?.parts ?? []) {
          for (const face of part.faces) {
            faces.emitVisible(part.variant, face, wx, wy, wz);
          }
        }
        continue;
      }

      const variant = this.#variants.get(
        voxelBlockId(packed),
        voxelTransform(packed)
      );
      if (variant === null) {
        continue;
      }

      if (coverage === null || variant.keepsCoveredFaces) {
        for (const face of variant.faces) {
          faces.emitVisible(variant, face, wx, wy, wz);
        }
        continue;
      }

      const cell = (linearIdx & mask) + 1 + (span * (
        ((linearIdx >> shift) & mask) + 1 + (span * ((linearIdx >> shiftZ) + 1))
      ));
      for (const face of variant.faces) {
        const { cull } = face;
        if (cull < 0) {
          faces.emitVisible(variant, face, wx, wy, wz);
          continue;
        }

        const covered = coverage[cell + steps[cull]];
        if (covered === COVERAGE_EMPTY) {
          faces.emit(variant, face, wx, wy, wz);
        }
        else if (
          covered < COVERAGE_EMPTY &&
          (covered & (1 << FACE_OPPOSITE[cull])) !== 0
        ) {
          stats.culledFaces++;
        }
        else {
          faces.emitVisible(variant, face, wx, wy, wz);
        }
      }
    }
  }
}
