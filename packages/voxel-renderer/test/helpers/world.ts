// Import Internal Dependencies
import {
  type VoxelCoord,
  type VoxelEntry,
  VoxelLayer,
  type VoxelLayerOptions,
  VoxelWorld
} from "../../src/document/world/index.ts";
import type { VoxelWorldContentCommand } from "../../src/document/commands/index.ts";
import {
  serializeVoxelLayer,
  type VoxelLayerJSON
} from "../../src/document/serialization/index.ts";
import { recordCommands } from "./fakes.ts";
import { makeVoxelEntry } from "./voxelEntry.ts";
import { flatPatch } from "./voxelPatch.ts";

export interface WorldFixture {
  world: VoxelWorld;
  layers: VoxelLayer[];
  commands: VoxelWorldContentCommand[];
}

export function makeWorld(
  ...layerNames: string[]
): WorldFixture {
  const world = new VoxelWorld(4);
  const layers = layerNames.map((name) => world.addLayer(name));

  return { world, layers, commands: recordCommands(world) };
}

export function makeLayer(
  options: Partial<VoxelLayerOptions> = {}
): VoxelLayer {
  return new VoxelLayer({
    id: "test",
    name: "Test",
    order: 0,
    chunkSize: 4,
    ...options
  });
}

export function layerNames(
  world: VoxelWorld
): string[] {
  return world.layers().map((layer) => layer.name);
}

export function writeVoxel(
  world: VoxelWorld,
  layerName: string,
  position: VoxelCoord,
  entry: VoxelEntry = makeVoxelEntry()
): void {
  world.silently(() => world.patchVoxels(layerName, flatPatch([
    position.x,
    position.y,
    position.z,
    entry.blockId,
    entry.transform
  ])));
}

export function clearAllDirty(
  world: VoxelWorld
): void {
  for (const { chunk } of world.chunks()) {
    chunk.dirty = false;
  }
}

export function voxelContent(
  layer: VoxelLayer
): Pick<VoxelLayerJSON, "palette" | "chunks"> {
  const { palette, chunks } = serializeVoxelLayer(layer);

  return { palette, chunks };
}
