// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";
import { LiveAssetRoom } from "@jolly-pixel/asset-server/testing";
import {
  CHUNK_SAMPLE_COUNT,
  ChunkCoord,
  ChunkGrid,
  OVERVIEW_SAMPLE_COUNT,
  encodeHeightBytes,
  decodeHeightBytes,
  GROUND_MATERIAL,
  MAX_TERRAIN_CHUNKS,
  terrainSnapshot,
  CHUNK_COORDINATE_RANGE
} from "@jolly-pixel/terrain.renderer";
import {
  decodeBase64,
  encodeBase64
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  TERRAIN_FILE,
  terrainAssetKind,
  TERRAIN_FILE_VERSION
} from "#src/index.ts";
import {
  cutHoles,
  heights,
  material,
  networkCommand,
  paint,
  tileHeights
} from "../helpers/terrain.ts";

// CONSTANTS
const kRockMap = { id: "rock-albedo", kind: "texture" };

function liveRoom() {
  return new LiveAssetRoom(terrainAssetKind());
}

function flatChunk(): Float32Array {
  return new Float32Array(CHUNK_SAMPLE_COUNT);
}

function chunkKeys(
  room: ReturnType<typeof liveRoom>
): string[] {
  return [...room.state.terrain.chunks()].map(({ coord }) => coord.key).sort();
}

describe("terrain asset kind", () => {
  test("a new terrain holds one flat chunk at the origin and the Ground material", () => {
    const { terrain, materials } = terrainAssetKind().create("asset");

    assert.deepEqual([...terrain.chunks()].map(({ coord }) => coord.key), ["0,0"]);
    const chunk = terrain.chunk(new ChunkCoord(0, 0));
    assert.ok(chunk);
    assert.ok(chunk.copyHeights().every((height) => height === 0));
    assert.deepEqual(materials.materials(), [GROUND_MATERIAL]);
  });

  test("serialize and load round-trip chunks, materials and parts in any part order", async() => {
    const handler = terrainAssetKind();
    const room = new LiveAssetRoom(handler);
    await room.receive("A", networkCommand({ action: "chunk-added", x: 1, z: 0, heights: heights(12.5) }));
    const rock = material("rock", 3, { albedo: kRockMap });
    await room.receive("A", networkCommand({ action: "material-added", material: rock }));
    await room.receive("A", networkCommand({ action: "texture-size-changed", size: 2048 }));
    await room.receive("A", networkCommand(paint(1, 0, { 0: 3, 5: 3 })));
    await room.receive("A", networkCommand(cutHoles(1, 0, { 6: true })));

    const manifest = await handler.serialize(room.state);
    assert.ok(handler.parts);
    const partIds = [...handler.parts.list(manifest)];
    assert.deepEqual(partIds, ["0_0", "0_0_splat", "1_0", "1_0_splat", "1_0_holes"]);
    for (const order of [partIds, partIds.toReversed()]) {
      const loaded = handler.create("copy");
      handler.load(loaded, manifest);
      for (const partId of order) {
        assert.ok(handler.parts);
        handler.parts.load(loaded, partId, await handler.parts.serialize(room.state, partId));
      }

      assert.deepEqual(terrainSnapshot(loaded), terrainSnapshot(room.state));
    }
  });

  test("a chunk's hole part is listed only while the chunk has holes", async() => {
    const handler = terrainAssetKind();
    const room = new LiveAssetRoom(handler);
    await room.receive("A", networkCommand(cutHoles(0, 0, { 3: true })));
    await room.receive("A", networkCommand(cutHoles(0, 0, { 3: false })));

    assert.ok(handler.parts);
    const partIds = [...handler.parts.list(await handler.serialize(room.state))];

    assert.deepEqual(partIds, ["0_0", "0_0_splat"]);
  });

  test("the document lists each chunk with its overview samples and their dominant materials", async() => {
    const handler = terrainAssetKind();
    const room = new LiveAssetRoom(handler);
    await room.receive("A", networkCommand({ action: "chunk-added", x: 1, z: 0, heights: heights(12.5) }));
    await room.receive("A", networkCommand(paint(1, 0, { 2: 7, 5: 9 })));

    const { chunks } = TERRAIN_FILE.decode(await handler.serialize(room.state));
    const zeros = Array<number>(OVERVIEW_SAMPLE_COUNT).fill(0);
    const painted = Object.assign([...zeros], { 2: 7, 5: 9 });

    assert.deepEqual(
      chunks.map(({ x, z, overview, materials }) => {
        assert.ok(overview !== undefined);
        assert.ok(materials !== undefined);
        const overviewBytes = decodeBase64(overview);
        assert.ok(overviewBytes);
        const samples = decodeHeightBytes(overviewBytes, OVERVIEW_SAMPLE_COUNT);
        assert.ok(samples);
        const materialBytes = decodeBase64(materials);
        assert.ok(materialBytes);

        return [x, z, [...samples], [...materialBytes]];
      }),
      [[0, 0, zeros, zeros], [1, 0, zeros.map(() => 12.5), painted]]
    );
  });

  test("a document may hold a chunk's heights and holes inline, at any tier", () => {
    const handler = terrainAssetKind();
    const holes = new Uint8Array(ChunkGrid.at(2).holeBytes);
    holes[0] = 1;
    const content = TERRAIN_FILE.encode({
      version: TERRAIN_FILE_VERSION,
      chunks: [
        { x: 0, z: 0, heights: encodeBase64(heights(3)) },
        {
          x: 1,
          z: 0,
          tier: 2,
          heights: encodeBase64(encodeHeightBytes(new Float32Array(ChunkGrid.at(2).sampleCount).fill(5))),
          holes: encodeBase64(holes)
        }
      ]
    });

    const model = handler.create("asset");
    handler.load(model, content);

    const refined = model.terrain.chunk(new ChunkCoord(1, 0));
    assert.ok(refined);
    const chunk = model.terrain.chunk(new ChunkCoord(0, 0));
    assert.ok(chunk);
    assert.ok(chunk.copyHeights().every((height) => height === 3));
    assert.deepEqual([refined.tier, refined.sample(127, 127), refined.holes.isHole(0, 0)], [2, 5, true]);
  });

  test("a part that is not a chunk of valid heights is refused", () => {
    const handler = terrainAssetKind();
    const terrain = handler.create("asset");
    const { parts } = handler;
    assert.ok(parts);

    assert.throws(
      () => parts.load(terrain, "0_0", new Uint8Array(8)),
      InvalidAssetFileError
    );
    assert.throws(
      () => parts.load(terrain, "origin", new Uint8Array(0)),
      InvalidAssetFileError
    );
  });

  for (const [invalid, heights] of [["heights", "AAAA"], ["base64", "%%%%"]]) {
    test(`load rejects a document with invalid ${invalid}`, () => {
      const handler = terrainAssetKind();
      const content = TERRAIN_FILE.encode({
        version: TERRAIN_FILE_VERSION,
        chunks: [{ x: 0, z: 0, heights }]
      });

      assert.throws(() => handler.load(handler.create("asset"), content), InvalidAssetFileError);
    });
  }

  test("load rejects a document listing a chunk twice and keeps the terrain", () => {
    const handler = terrainAssetKind();
    const model = handler.create("asset");
    const content = TERRAIN_FILE.encode({
      version: TERRAIN_FILE_VERSION,
      chunks: [{ x: 1, z: 0 }, { x: 1, z: 0 }]
    });

    assert.throws(() => handler.load(model, content), InvalidAssetFileError);
    assert.deepEqual([...model.terrain.chunks()].map(({ coord }) => coord.key), ["0,0"]);
  });

  test("a chunk is admitted only next to an existing one", async() => {
    const room = liveRoom();
    await room.receive("A", networkCommand({ action: "chunk-added", x: 2, z: 0, heights: heights(0) }));
    await room.receive("A", networkCommand({ action: "chunk-added", x: 1, z: 1, heights: heights(0) }));
    await room.receive("A", networkCommand({ action: "chunk-added", x: 0, z: -1, heights: heights(0) }));

    assert.deepEqual(chunkKeys(room), ["0,-1", "0,0"]);
  });

  test("a chunk with heights outside the range is refused", async() => {
    const room = liveRoom();
    await room.receive("A", networkCommand({ action: "chunk-added", x: 1, z: 0, heights: heights(5000) }));

    assert.deepEqual(chunkKeys(room), ["0,0"]);
  });

  test("the last chunk cannot be removed", async() => {
    const room = liveRoom();
    await room.receive("A", networkCommand({ action: "chunk-removed", x: 0, z: 0 }));

    assert.deepEqual(chunkKeys(room), ["0,0"]);
  });

  test(`no chunk is admitted past ${MAX_TERRAIN_CHUNKS}`, async() => {
    const room = liveRoom();
    const side = Math.sqrt(MAX_TERRAIN_CHUNKS);
    for (let index = 1; index < MAX_TERRAIN_CHUNKS; index++) {
      const coord = new ChunkCoord(index % side, Math.floor(index / side));
      room.state.terrain.addChunk(coord, { heights: flatChunk() });
    }
    await room.receive("A", networkCommand({ action: "chunk-added", x: side, z: 0, heights: heights(0) }));

    assert.equal(room.state.terrain.has(new ChunkCoord(side, 0)), false);
    assert.equal(room.state.terrain.size, MAX_TERRAIN_CHUNKS);
  });

  test("a chunk outside the coordinate range does not parse", async() => {
    const room = liveRoom();
    const { max } = CHUNK_COORDINATE_RANGE;
    room.state.terrain.addChunk(new ChunkCoord(max, 0), { heights: flatChunk() });
    async function add(x: number): Promise<void> {
      await room.receive("A", networkCommand({ action: "chunk-added", x, z: 0, heights: heights(0) }));
    }
    await assert.rejects(() => add(max + 1), /does not parse/);
    await add(max - 1);

    assert.deepEqual(chunkKeys(room), ["0,0", `${max - 1},0`, `${max},0`]);
  });

  test(
    "a height patch keeps its valid tiles and answers the author with the refused ones' heights",
    async() => {
      const room = liveRoom();
      await room.connect("A");
      room.take("A");
      function flat(tile: number) {
        return { x: 0, z: 0, tile, heights: encodeHeightBytes(tileHeights(4)) };
      }
      const invalid = [
        { ...flat(1), x: 5 },
        { ...flat(1), heights: encodeHeightBytes(tileHeights(5000)) },
        { ...flat(1), heights: heights(4) }
      ];
      for (const [index, tile] of invalid.entries()) {
        await room.receive("A", networkCommand({
          action: "heights-patched",
          tiles: [flat(index + 2), tile]
        }));
      }

      const chunk = room.state.terrain.chunk(new ChunkCoord(0, 0));
      assert.ok(chunk);
      const admitted = [chunk.tileHeights(2, 0), chunk.tileHeights(3, 0), chunk.tileHeights(0, 1)];
      assert.deepEqual(admitted.map((heights) => heights[0]), [4, 4, 4]);
      assert.deepEqual(chunk.tileHeights(1, 0), tileHeights(0));
      const corrections = room.take("A").filter((message) => message.type === "correction");
      assert.deepEqual(corrections.map(({ data }) => "tiles" in data && data.tiles.map(({ tile }) => tile)), [
        [2],
        [1],
        [1]
      ]);
    }
  );

  test("a height patch naming a tile twice is refused whole", async() => {
    const room = liveRoom();
    const tile = { x: 0, z: 0, tile: 0, heights: encodeHeightBytes(tileHeights(4)) };
    await room.receive("A", networkCommand({ action: "heights-patched", tiles: [tile, tile] }));

    const chunk = room.state.terrain.chunk(new ChunkCoord(0, 0));
    assert.ok(chunk);
    assert.deepEqual(chunk.tileHeights(0, 0), tileHeights(0));
  });
});
