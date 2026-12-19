// Import Node.js Dependencies
import { performance } from "node:perf_hooks";
import { setTimeout } from "node:timers/promises";
import { Worker } from "node:worker_threads";

// Import Internal Dependencies
import { VoxelDocument } from "../src/document/VoxelDocument.ts";
import { VoxelPatchBuilder } from "../src/document/world/editing/VoxelPatchBuilder.ts";
import { packVoxel } from "../src/document/world/storage/packedVoxel.ts";
import { VoxelView } from "../src/view/VoxelView.ts";
import type { MeshWorkerOptions } from "../src/view/workers/ChunkMeshWorkers.ts";
import type { BlockDefinition } from "../src/document/blocks/BlockDefinition.ts";
import { TerrainBlock } from "../examples/noise-world/blocks.ts";
import {
  generateTerrain,
  type TerrainOptions
} from "../examples/noise-world/terrain.ts";

// CONSTANTS
export const TERRAIN_LAYER = "Terrain";
export const WATER_LAYER = "Water";
export const TILE_SIZE = 8;
export const COLS = 4;
const kFrameMs = 1000 / 60;

export interface PopulatedTerrain {
  voxelCount: number;
}

export interface BenchViewOptions {
  workers?: MeshWorkerOptions;
  ambientOcclusion?: number;
}

export function createBenchView(
  chunkSize: number,
  options: BenchViewOptions = {}
): VoxelView {
  const { workers, ambientOcclusion = 0 } = options;
  const document = new VoxelDocument({
    chunkSize,
    layers: [
      TERRAIN_LAYER,
      WATER_LAYER
    ],
    blocks: terrainBlocks()
  });
  const view = new VoxelView(document, {
    rendering: {
      alphaTest: 0.5
    },
    lighting: {
      ambientOcclusion
    },
    meshing: {
      workers
    }
  });
  view.loadBlockset(
    {
      id: "terrain",
      src: "memory://terrain",
      tileSize: TILE_SIZE,
      cols: COLS,
      rows: Math.ceil(Object.keys(TerrainBlock).length / COLS)
    },
    mockTexture()
  );

  return view;
}

export function populateTerrain(
  view: VoxelView,
  options: TerrainOptions
): PopulatedTerrain {
  const terrain = new VoxelPatchBuilder();
  const water = new VoxelPatchBuilder();
  generateTerrain(
    (position, blockId) => {
      (blockId === TerrainBlock.Water ? water : terrain)
        .push(position, packVoxel(blockId, 0));
    },
    options
  );
  view.document.world.patchVoxels(TERRAIN_LAYER, terrain.toPatch());
  view.document.world.patchVoxels(WATER_LAYER, water.toPatch());

  return {
    voxelCount: terrain.cellCount + water.cellCount
  };
}

function terrainBlocks(): BlockDefinition[] {
  return Object.values(TerrainBlock).map((id, index) => {
    return {
      id,
      name: `Block ${id}`,
      shapeId: "cube",
      collidable: true,
      faceTextures: {},
      defaultTexture: {
        blocksetId: "terrain",
        col: index % COLS,
        row: Math.floor(index / COLS)
      }
    };
  });
}

function mockTexture(): any {
  return {
    magFilter: 0,
    minFilter: 0,
    colorSpace: "",
    generateMipmaps: true,
    image: {
      width: COLS * TILE_SIZE,
      height: 2 * TILE_SIZE
    },
    dispose() {
    }
  };
}

export function nodeMeshWorkers(
  count: number
): MeshWorkerOptions {
  return {
    count,
    createWorker() {
      const worker = new Worker(new URL("./meshWorker.ts", import.meta.url));

      return {
        postMessage(message) {
          worker.postMessage(message);
        },
        addEventListener(
          type: "message" | "error",
          listener: (event: MessageEvent) => void
        ) {
          worker.on(type, (data: unknown) => listener(new MessageEvent(type, { data })));
        },
        terminate() {
          void worker.terminate();
        }
      };
    }
  };
}

export function flushed(
  view: VoxelView
): number {
  const start = performance.now();
  view.flush();

  return performance.now() - start;
}

export async function settle(
  view: VoxelView,
  frameMs = kFrameMs
): Promise<number> {
  const idle = performance.eventLoopUtilization();
  do {
    const start = performance.now();
    view.tick(0);
    await setTimeout(Math.max(0, frameMs - (performance.now() - start)));
  } while (view.pendingRebuilds > 0);

  return performance.eventLoopUtilization(idle).active;
}
