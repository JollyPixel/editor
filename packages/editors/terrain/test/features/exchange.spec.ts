// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  encodeGrayPng,
  type GrayImage
} from "@jolly-pixel/image";
import {
  ChunkCoord,
  ChunkGrid,
  ChunkRect,
  SPLAT_TEXELS
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TerrainExchange,
  type ExchangeFile
} from "#src/features/exchange/model/TerrainExchange.ts";
import {
  editingSetup,
  flatTile
} from "../helpers/editing.ts";

// CONSTANTS
const kRect = new ChunkRect({ x: 0, z: 0, columns: 2, rows: 1 });
const kAway = new ChunkRect({ ...kRect, x: 50 });
const kTooWide = new ChunkRect({ ...kRect, columns: 256 });
const kPixel: GrayImage = { width: 1, height: 1, depth: 16, samples: Uint16Array.of(65535) };
const kRange = { min: 0, max: 10 };

function exchangeSetup(
  height = 40
) {
  const editing = editingSetup([[0, 0], [1, 0]], (terrain) => {
    terrain.addMaterial({ name: "Ground" });
    terrain.addMaterial({ name: "Old Dark_Ground" });
    terrain.patch("heights", [flatTile({ x: 64, z: 0 }, height)]);
  });
  const { document, history } = editing;

  return {
    ...editing,
    exchange: new TerrainExchange({ document, history, baseName: "world" }),
    chunk: () => document.terrain.chunk(new ChunkCoord(1, 0))
  };
}

function textFile(
  name: string,
  text = "{}"
): ExchangeFile {
  return { name, bytes: new TextEncoder().encode(text) };
}

describe("TerrainExchange", () => {
  for (const [format, name, height] of [
    ["png", "world.png", 40],
    ["raw", "world.r16", 40],
    ["png", "world.png", 0]
  ] as const) {
    test(`a ${format} heightmap ${height} m high and its sidecar import back with one undo step`, async() => {
      const { history, exchange, chunk, undo, undoCount } = exchangeSetup(height);
      const files = await exchange.exportHeightmap(kRect, 1, format);
      assert.deepEqual(files.map((file) => file.name), [name, "world.json"]);

      const { image, sidecar } = await exchange.chooseHeightmap(files);
      assert.deepEqual(sidecar?.rect, { x: 0, z: 0, columns: 2, rows: 1 });
      await exchange.importHeightmap(image, kRect, 1, { min: 0, max: sidecar.max * 2 });

      assert.equal(chunk()?.height(0, 0), height * 2);
      assert.equal(undoCount(), 1);
      assert.equal(history.state("terrain").undoLabel, "Import heightmap");
      undo();
      assert.equal(chunk()?.height(0, 0), height);
    });
  }

  test("masks are named after painted materials, matched back by the longest name, and import", async() => {
    const { document, exchange, chunk, undo } = exchangeSetup();
    const [ground, dark] = document.materials.materials();
    const files = await exchange.exportSplat(kRect);
    assert.deepEqual(files.map(({ name }) => name), ["world_ground.png"]);

    const bytes = await encodeGrayPng({ ...kPixel, depth: 8, samples: Uint16Array.of(255) });
    const masks = await exchange.chooseMasks([
      ...files,
      { name: "other.png", bytes },
      { name: "World_Old Dark_Ground.PNG", bytes }
    ]);
    assert.deepEqual(masks.map(({ slot }) => slot), [ground.slot, null, dark.slot]);
    assert.equal(masks[0].image.width, SPLAT_TEXELS * 2);

    await exchange.importSplat(kRect, [{ slot: dark.slot, image: masks[2].image }]);
    assert.equal(chunk()?.splat.dominantSlot(0, 0), dark.slot);
    undo();
    assert.equal(chunk()?.splat.dominantSlot(0, 0), ground.slot);
  });

  test("an image of another size is stretched over the rectangle at the chosen tier", async() => {
    const { exchange, chunk } = exchangeSetup();
    await exchange.importHeightmap(kPixel, kRect, 2, kRange);

    assert.equal(chunk()?.copyHeights().length, ChunkGrid.at(2).sampleCount);
    assert.equal(chunk()?.sample(127, 127), kRange.max);
  });

  test("the whole rectangle spans every chunk", () => {
    const { document, exchange } = exchangeSetup();
    document.addChunk(1, -1);

    assert.deepEqual(exchange.wholeRect(), new ChunkRect({ x: 0, z: -1, columns: 2, rows: 2 }));
  });

  test("what cannot be exported, read or written is refused with its reason", async() => {
    const { document, exchange, undoCount } = exchangeSetup();
    const masks = [{ slot: 0, image: kPixel }];
    const refusals: [reason: RegExp, refused: () => Promise<unknown>][] = [
      [/image side stops/, () => exchange.exportHeightmap(kTooWide, 2, "png")],
      [/image side stops/, () => exchange.exportSplat(kTooWide)],
      [/image side stops/, () => exchange.importHeightmap(kPixel, kTooWide, 4, kRange)],
      [/image side stops/, () => exchange.importSplat(kTooWide, masks)],
      [/holds no chunk/, () => exchange.exportHeightmap(kAway, 1, "png")],
      [/holds no chunk/, () => exchange.exportSplat(kAway)],
      [/holds no chunk/, () => exchange.importSplat(kAway, masks)],
      [/must touch the terrain/, () => exchange.importHeightmap(kPixel, kAway, 1, kRange)],
      [/must not be above/, () => exchange.importHeightmap(kPixel, kRect, 1, { min: 2, max: 1 })],
      [/map\.json is not/, () => exchange.chooseHeightmap([textFile("map.png"), textFile("map.json")])],
      [/Choose a PNG or RAW/, () => exchange.chooseHeightmap([textFile("map.json")])]
    ];
    for (const [message, refused] of refusals) {
      await assert.rejects(refused, { name: "InvalidImageError", message });
    }
    assert.equal(undoCount(), 0);

    for (const start of [
      () => exchange.importHeightmap(kPixel, kRect, 1, kRange),
      () => exchange.importSplat(kRect, masks)
    ]) {
      const importing = start();
      document.removeChunk(0, 0);
      await assert.rejects(importing, { name: "InvalidImageError", message: /changed while importing/ });
      document.addChunk(0, 0);
    }
  });
});
