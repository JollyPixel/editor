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
import { texture } from "./helpers/editing.ts";

function viewerSetup(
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
    materials: [{ ...GROUND_MATERIAL, albedo: texture("grass-texture") }]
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

  return {
    opened,
    released,
    viewer,
    loaded: (x: number) => document.terrain.has(new ChunkCoord(x, 0)),
    show: () => {
      const shown = viewer.open((detach) => detach);
      const view = new TerrainView(shown.terrain, { changes: shown.changes });

      return { shown, detach: shown.attach(view) };
    }
  };
}

describe("TerrainViewer", () => {
  test("loads the chunks around the first terrain shown, then around the next one", () => {
    const { loaded, show } = viewerSetup(40);
    const first = show();
    const second = show();

    first.shown.follow(new ChunkCoord(0, 0));
    second.shown.follow(new ChunkCoord(39, 0));
    assert.deepEqual([loaded(0), loaded(39)], [true, false]);
    assert.equal(first.shown.terrain.chunk(new ChunkCoord(0, 0))?.height(0, 0), 3);

    first.detach();
    second.shown.follow(new ChunkCoord(39, 0));
    assert.equal(loaded(39), true);
    second.detach();
  });

  test("is ready with the middle of the terrain and its textures loaded, freed on release", async() => {
    const { opened, released, viewer, loaded } = viewerSetup(41);
    await viewer.ready;

    assert.equal(loaded(20), true);
    assert.deepEqual(opened, ["island", "grass-texture"]);
    viewer.release();
    assert.deepEqual(released, ["grass-texture", "island"]);
  });

  test("shares one texture lease between the terrains shown, freed with the last one", () => {
    const { opened, released, viewer, show } = viewerSetup(1);
    const first = show();
    const second = show();
    assert.deepEqual(opened, ["island", "grass-texture"]);

    first.detach();
    assert.deepEqual(released, []);
    second.detach();
    assert.deepEqual(released, ["grass-texture"]);
    viewer.release();
    assert.deepEqual(released, ["grass-texture", "island"]);
  });
});
