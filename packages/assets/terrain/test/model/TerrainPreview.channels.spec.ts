// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ChunkCoord,
  TileCoord
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TerrainDocument,
  TerrainPreview
} from "#src/network/client.ts";
import {
  cutHoles,
  holeTile,
  paint,
  splatTile
} from "../helpers/terrain.ts";

// CONSTANTS
const kTile = new TileCoord(new ChunkCoord(0, 0), 1, 1);
const kNextTile = new TileCoord(kTile.chunk, 2, 1);

function previewSetup() {
  const document = new TerrainDocument();
  document.addChunk(0, 0);

  return { document, preview: new TerrainPreview(document) };
}

describe("TerrainPreview splat and hole strokes", () => {
  test("a cancelled paint or hole stroke uncovers the confirmed tiles", () => {
    const { document, preview } = previewSetup();
    const chunk = preview.terrain.chunk(kTile.chunk);
    assert.ok(chunk);
    const changed: string[] = [];
    preview.on("tilesChanged", (channel) => changed.push(channel));

    const painting = preview.beginStroke("splat");
    painting.write([{ tile: kTile, splat: splatTile(4) }]);
    assert.deepEqual(chunk.splat.tile(kTile.x, kTile.z), splatTile(4));
    painting.cancel();
    assert.deepEqual(chunk.splat.tile(kTile.x, kTile.z), splatTile(0));

    const cutting = preview.beginStroke("holes");
    cutting.write([{ tile: kTile, holes: holeTile(true) }]);
    assert.deepEqual(chunk.holes.tile(kTile.x, kTile.z), holeTile(true));
    cutting.cancel();
    assert.deepEqual(chunk.holes.tile(kTile.x, kTile.z), holeTile(false));

    assert.deepEqual(changed, ["splat", "splat", "holes", "holes"]);
    assert.equal(document.terrain.chunk(kTile.chunk)?.holes.empty, true);
  });

  test("a remote paint replaces the stroke's paint on its tile and leaves the other channels", () => {
    const { document, preview } = previewSetup();
    const stroke = preview.beginStroke("splat");
    stroke.write([
      { tile: kTile, splat: splatTile(4) },
      { tile: kNextTile, splat: splatTile(4) }
    ]);
    const changed: unknown[] = [];
    preview.on("tilesChanged", (channel, tiles) => changed.push([channel, tiles.map(({ key }) => key)]));

    document.applyRemote(paint(0, 0, { [kTile.index]: 2 }), "peer");
    document.applyRemote(cutHoles(0, 0, { [kNextTile.index]: true }), "peer");

    const shown = preview.terrain.chunk(kTile.chunk);
    assert.ok(shown);
    assert.deepEqual(shown.splat.tile(kTile.x, kTile.z), splatTile(2));
    assert.deepEqual(shown.splat.tile(kNextTile.x, kNextTile.z), splatTile(4));
    assert.deepEqual(changed, [["splat", [kTile.key]], ["holes", [kNextTile.key]]]);
    assert.equal(stroke.commit(), true);
    assert.deepEqual(document.terrain.chunk(kTile.chunk)?.splat.tile(kTile.x, kTile.z), splatTile(2));
  });
});
