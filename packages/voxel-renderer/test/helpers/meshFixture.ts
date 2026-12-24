// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  type VoxelLayer,
  VoxelWorld
} from "../../src/document/world/index.ts";
import {
  BlockRegistry,
  type BlockDefinition
} from "../../src/document/blocks/index.ts";
import {
  BlendGroupList,
  type BlendGroupJSON
} from "../../src/document/materials/index.ts";
import { BlockShapeRegistry } from "../../src/document/blocks/shape/index.ts";
import { BlocksetAtlases } from "../../src/view/atlases/index.ts";
import {
  VoxelMeshBuilder,
  type ChunkGeometryKey,
  type PulledChunkGeometry
} from "../../src/view/meshing/index.ts";
import { makeBlockDef } from "./blocks.ts";
import { registerAtlas } from "./atlas.ts";
import {
  CHUNK_SIZE,
  CUBE_ID,
  RAMP_ID,
  STAIR_ID
} from "./ids.ts";

export type Vec3Tuple = [number, number, number];

export interface MeshFixture {
  world: VoxelWorld;
  layer: VoxelLayer;
  builder: VoxelMeshBuilder;
  blockRegistry: BlockRegistry;
  atlases: BlocksetAtlases;
}

export interface MeshFixtureOptions {
  chunkSize?: number;
  ambientOcclusion?: boolean;
  blocks?: BlockDefinition[];
  blendGroups?: BlendGroupJSON[];
}

export function makeMeshFixture(
  options: MeshFixtureOptions = {}
): MeshFixture {
  const {
    chunkSize = CHUNK_SIZE,
    ambientOcclusion = false,
    blocks = [],
    blendGroups = []
  } = options;
  const world = new VoxelWorld(chunkSize);
  const layer = world.addLayer("test");
  const blockRegistry = new BlockRegistry([
    makeBlockDef(CUBE_ID, "cube"),
    makeBlockDef(RAMP_ID, "ramp"),
    makeBlockDef(STAIR_ID, "stair"),
    ...blocks
  ]);
  const atlases = new BlocksetAtlases();
  registerAtlas(atlases);
  const builder = new VoxelMeshBuilder({
    world,
    blockRegistry,
    shapeRegistry: BlockShapeRegistry.createDefault(),
    atlases,
    blendGroups: new BlendGroupList(blendGroups),
    ambientOcclusion
  });

  return { world, layer, builder, blockRegistry, atlases };
}

export function place(
  target: MeshFixture | VoxelLayer,
  [x, y, z]: Vec3Tuple,
  blockId = CUBE_ID,
  transform = 0
): void {
  const layer = "layer" in target ? target.layer : target;
  layer.writeVoxelAt({ x, y, z }, { blockId, transform });
}

export function buildChunk(
  { layer, builder }: MeshFixture,
  chunkCoords: Vec3Tuple = [0, 0, 0]
): Map<ChunkGeometryKey, PulledChunkGeometry> {
  const chunk = layer.chunkAt(...chunkCoords);
  assert.ok(chunk);

  return builder.buildChunkGeometries([{ layer, chunk }]);
}

export function firstGeometry(
  fixture: MeshFixture,
  chunkCoords?: Vec3Tuple
): PulledChunkGeometry {
  const [geometry] = buildChunk(fixture, chunkCoords).values();
  assert.ok(geometry);

  return geometry;
}
