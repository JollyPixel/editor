// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TerrainDocument } from "@jolly-pixel/asset.terrain/client";
import type {
  AssetOpener,
  AssetDocumentKind
} from "@jolly-pixel/asset-server/client";
import { TextureDocument } from "@jolly-pixel/asset.scene/contract";
import {
  CHUNK_SAMPLE_COUNT,
  ChunkContents,
  ChunkCoord,
  TerrainView,
  GROUND_MATERIAL
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TERRAIN_DOCUMENT_KIND,
  TerrainViewer
} from "#src/viewer/TerrainViewer.ts";

function setup(
  length: number
) {
  const document = new TerrainDocument();
  document.stream.connect({
    subscribe: (coords) => {
      for (const coord of coords) {
        document.stream.received(coord, { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(3) });
      }
    },
    unsubscribe: () => undefined,
    read: (coords) => Promise.resolve(coords.map((coord) => new ChunkContents(coord)))
  });
  document.load({
    chunks: Array.from({ length }, (_, x) => {
      return { x, z: 0 };
    }),
    materials: [{
      ...GROUND_MATERIAL,
      id: "grass",
      slot: 0,
      albedo: { id: "grass-texture", kind: "texture" }
    }]
  });
  const opened: string[] = [];
  const released: string[] = [];
  const assets = {
    open: (kind: AssetDocumentKind<unknown>, assetId: string) => {
      opened.push(assetId);

      return {
        document: kind === TERRAIN_DOCUMENT_KIND ? document : new TextureDocument(),
        ready: Promise.resolve(),
        release: () => released.push(assetId)
      };
    }
  };
  const viewer = new TerrainViewer({
    assets: assets as unknown as AssetOpener,
    terrainId: "island"
  });
  function show() {
    const terrain = viewer.open((detach) => detach);
    const view = new TerrainView(terrain.terrain, { changes: terrain.changes });

    return { terrain, view, detach: terrain.attach(view) };
  }

  return { document, opened, released, viewer, show };
}

describe("TerrainViewer", () => {
  test("loads the chunks around the first terrain shown, then around the next one", () => {
    const { document, show } = setup(40);
    const first = show();
    const second = show();

    first.terrain.follow(new ChunkCoord(0, 0));
    second.terrain.follow(new ChunkCoord(39, 0));
    assert.equal(document.terrain.has(new ChunkCoord(0, 0)), true);
    assert.equal(document.terrain.has(new ChunkCoord(39, 0)), false);
    assert.equal(first.terrain.terrain.chunk(new ChunkCoord(0, 0))?.height(0, 0), 3);

    first.detach();
    second.terrain.follow(new ChunkCoord(39, 0));
    assert.equal(document.terrain.has(new ChunkCoord(39, 0)), true);
    second.detach();
  });

  test("is ready once the middle of the terrain and its textures are loaded", async() => {
    const { document, opened, viewer } = setup(41);

    await viewer.ready;

    assert.equal(document.terrain.has(new ChunkCoord(20, 0)), true);
    assert.deepEqual(opened, ["island", "grass-texture"]);
  });

  test("shares one texture lease between the terrains shown and frees every lease", () => {
    const { opened, released, viewer, show } = setup(1);
    const first = show();
    const second = show();
    assert.deepEqual(opened, ["island", "grass-texture"]);

    first.detach();
    assert.deepEqual(released, []);
    second.detach();
    viewer.release();
    assert.deepEqual(released, ["grass-texture", "island"]);
  });
});
