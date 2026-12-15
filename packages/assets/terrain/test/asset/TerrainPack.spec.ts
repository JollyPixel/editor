// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ChunkCoord,
  TerrainModel,
  terrainManifest
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { terrainAssetKind } from "#src/asset/terrainAssetKind.ts";
import { TerrainPack } from "#src/asset/TerrainPack.ts";
import { material } from "../helpers/terrain.ts";
import { stripModel } from "../helpers/packedTerrain.ts";

describe("TerrainPack", () => {
  it("reads back the manifest and the contents of every chunk", () => {
    const model = stripModel(3, [material("grass", 0)]);
    const pack = TerrainPack.parse(TerrainPack.capture(model).toBytes());

    assert.deepEqual(pack.manifest, terrainManifest(model));
    for (const chunk of model.terrain.chunks()) {
      assert.deepEqual(pack.chunk(chunk.coord), chunk.contents());
    }
    assert.equal(pack.chunk(new ChunkCoord(9, 9)), null);
  });

  it("refuses a file cut short", () => {
    const bytes = TerrainPack.capture(stripModel(1)).toBytes();

    assert.throws(() => TerrainPack.parse(bytes.subarray(0, -1)), RangeError);
  });

  it("is built the same from the live state and from the stored parts", async() => {
    const kind = terrainAssetKind();
    assert.ok(kind.build && kind.parts);
    const live = stripModel(3, [material("grass", 0)]);
    const manifest = await kind.serialize(live);
    const stored = new TerrainModel();
    kind.load(stored, manifest);
    for (const partId of kind.parts.list(manifest)) {
      kind.parts.load(stored, partId, await kind.parts.serialize(live, partId));
    }

    assert.deepEqual(
      await kind.build.build(stored, manifest),
      await kind.build.build(live, manifest)
    );
  });
});
