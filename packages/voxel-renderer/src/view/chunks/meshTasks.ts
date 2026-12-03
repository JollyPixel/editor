// Import Internal Dependencies
import type { VoxelLayer } from "../../document/world/VoxelLayer.ts";
import type { MeshTask } from "../workers/ChunkMeshWorkers.ts";
import type { ChunkRebuildPlan } from "./ChunkMeshStore.ts";
import type { CoarseNode } from "./CoarseLevels.ts";

// CONSTANTS
const kChunkBorder = 1;
const kCoarseBorderCells = 2;

export interface ChunkMeshTask extends MeshTask {
  kind: "chunk";
  plan: ChunkRebuildPlan;
}

export interface CoarseMeshTask extends MeshTask {
  kind: "coarse";
  node: CoarseNode;
}

export type PipelineMeshTask =
  | ChunkMeshTask
  | CoarseMeshTask;

export function chunkMeshTask(
  plan: ChunkRebuildPlan,
  chunkSize: number
): ChunkMeshTask {
  return {
    kind: "chunk",
    plan,
    key: plan.target.key,
    level: 0,
    region: {
      origin: plan.origin,
      extent: chunkSize,
      border: kChunkBorder
    },
    members: plan.members.map(({ layer, chunk }) => {
      return {
        layer,
        cx: chunk.cx,
        cy: chunk.cy,
        cz: chunk.cz
      };
    })
  };
}

export function coarseMeshTask(
  node: CoarseNode,
  layers: readonly VoxelLayer[]
): CoarseMeshTask {
  const { key, level, origin, span, scale, cx, cy, cz } = node;

  return {
    kind: "coarse",
    node,
    key,
    level,
    region: {
      origin,
      extent: span,
      border: kCoarseBorderCells * scale
    },
    members: layers.map((layer) => {
      return {
        layer,
        cx,
        cy,
        cz
      };
    })
  };
}
