// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetReference } from "@jolly-pixel/asset";
import { openRuntimeAssets } from "@jolly-pixel/asset.common/testing";
import { ChunkCoord } from "@jolly-pixel/terrain.renderer";
import { TERRAIN_SOURCE } from "@jolly-pixel/terrain.renderer/engine";

// Import Internal Dependencies
import { TerrainPack } from "#src/asset/TerrainPack.ts";
import { RUNTIME_COMPONENTS } from "#src/runtime/index.ts";
import { material } from "../helpers/terrain.ts";
import { stripModel } from "../helpers/packedTerrain.ts";

// CONSTANTS
const kTerrainPath = "maps/island.terrain.json";
const kTexturePath = "textures/grass.png";

test("TerrainLoader reads the built terrain and the textures of its materials", async(t) => {
  const model = stripModel(2, [
    material("grass", 0, {
      albedo: { id: "grass-texture", kind: "texture" },
      normal: { id: "deleted-texture", kind: "texture" }
    })
  ]);
  const { assets, requested } = openRuntimeAssets(t, RUNTIME_COMPONENTS.loaders ?? [], [
    {
      id: "island",
      kind: "terrain",
      path: kTerrainPath,
      content: TerrainPack.capture(model).toBytes()
    },
    {
      id: "grass-texture",
      kind: "texture",
      path: kTexturePath,
      content: new Uint8Array([1, 2, 3])
    }
  ]);

  const source = await assets.load(new AssetReference("island", TERRAIN_SOURCE));
  const opened = source.open();
  opened.follow(new ChunkCoord(0, 0));

  assert.equal(opened.terrain.chunk(new ChunkCoord(1, 0))?.height(0, 0), 1);
  assert.deepEqual(requested, [kTerrainPath, kTexturePath]);
});
