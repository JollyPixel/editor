// Import Third-party Dependencies
import {
  voxelBlockId,
  VoxelWorld,
  type VoxelCoord,
  type VoxelTemplateVoxel
} from "@jolly-pixel/voxel.renderer";

export type BlockCells = Record<string, number>;
export type PackedCells = Record<string, [packed: number, partner: number]>;

export function cell(
  x: number,
  y: number,
  z: number
): VoxelCoord {
  return {
    x,
    y,
    z
  };
}

export function fillLayer(
  world: VoxelWorld,
  layerName: string,
  cells: BlockCells = {}
): void {
  if (world.findLayer(layerName) === undefined) {
    world.addLayer(layerName);
  }
  world.placeVoxelBulk(layerName, Object.entries(cells).map(([key, blockId]) => {
    const [x, y, z] = key.split(",").map(Number);

    return {
      position: cell(x, y, z),
      blockId
    };
  }));
}

export function createWorld(
  layers: Record<string, BlockCells>
): VoxelWorld {
  const world = new VoxelWorld();
  for (const [layerName, cells] of Object.entries(layers)) {
    fillLayer(world, layerName, cells);
  }

  return world;
}

export function packedCells(
  voxels: Iterable<VoxelTemplateVoxel>,
  offset: VoxelCoord = cell(0, 0, 0)
): PackedCells {
  const cells: PackedCells = {};
  for (const [x, y, z, packed, partner] of voxels) {
    cells[`${x + offset.x},${y + offset.y},${z + offset.z}`] = [packed, partner];
  }

  return cells;
}

export function readPacked(
  world: VoxelWorld,
  layerName: string
): PackedCells {
  const layer = world.findLayer(layerName);

  return layer === undefined ? {} : packedCells(layer.localVoxels(), layer.position);
}

export function readCells(
  world: VoxelWorld,
  layerName: string
): BlockCells {
  return Object.fromEntries(
    Object.entries(readPacked(world, layerName)).map(
      ([key, [packed]]) => [key, voxelBlockId(packed)]
    )
  );
}
