// Import Third-party Dependencies
import { TestStudio } from "@jolly-pixel/golem.kit/testing";
import type { ResolvedTileRef, VoxelWorldCommand } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  blocksetAsset,
  blocksetAssetKind,
  voxelMapAssetKind
} from "#src/index.ts";
import { GOLEM_KINDS } from "#src/golem/index.ts";
import { makeResolvedBlockDef } from "./blocks.ts";

export async function defineBlock(
  studio: TestStudio,
  path: string,
  name = "stone",
  faceTextures: Record<string, ResolvedTileRef> = {}
) {
  const { id } = studio.host(path, blocksetAssetKind());
  const blockset = await studio.open(id, "blockset");
  await blockset.apply([
    {
      action: "block-defined",
      block: makeResolvedBlockDef(1, "cube", { name, faceTextures })
    }
  ]);
  await blockset.settled();

  return blockset;
}

export function blocksetAdded(
  id: string,
  slot: number,
  assetId: string
): VoxelWorldCommand {
  return {
    action: "blockset-added",
    blockset: { id, slot, asset: blocksetAsset(assetId) }
  };
}

export async function openField() {
  const studio = new TestStudio({ kinds: GOLEM_KINDS });
  const { id, room } = studio.host("maps/field.voxelmap.json", voxelMapAssetKind());
  const blockset = await defineBlock(studio, "maps/field.blockset.json");
  const map = await studio.open(id, "voxelmap");
  await map.apply([blocksetAdded("default", 0, blockset.id)]);
  await map.addLayer({ name: "Ground" });
  await map.settled();

  return { studio, map, room };
}
