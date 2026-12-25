// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  MAX_QUERY_CELLS,
  UnknownBlockError,
  VoxelBox
} from "#src/golem/index.ts";
import { VOXEL_MAP_GOLEM_KIND } from "#src/golem/voxelMapGolemKinds.ts";
import { VOXEL_BRUSH_PRESENCE_KEY } from "#src/network/client.ts";
import { ORIGIN } from "../helpers/commands.ts";
import {
  blocksetAdded,
  defineBlock,
  openField
} from "../helpers/golem.ts";

// CONSTANTS
const kGround = {
  min: ORIGIN,
  max: { x: 3, y: 1, z: 2 },
  layer: "Ground"
};
const { intents } = VOXEL_MAP_GOLEM_KIND;

describe("VoxelMapAsset", () => {
  test("its intents fill, clear and read boxes, with the golem's brush on the last cell", async() => {
    const { map, room } = await openField();

    assert.equal(await intents.fillBox.run(map, { ...kGround, block: "stone" }), 24);
    assert.equal(await intents.clearBox.run(map, {
      min: { x: 0, y: 1, z: 0 },
      max: { x: 9, y: 9, z: 0 },
      layer: "Ground"
    }), 4);
    await map.settled();

    assert.partialDeepStrictEqual(await intents.summary.run(map, {}), {
      voxelCount: 20,
      layers: [{ name: "Ground", voxelCount: 20, bounds: { min: ORIGIN, max: kGround.max } }]
    });
    assert.deepEqual(await intents.heightmap.run(map, {
      min: ORIGIN,
      max: { x: 1, y: 5, z: 1 }
    }), { min: { x: 0, z: 0 }, heights: [[0, 0], [1, 1]] });
    assert.deepEqual(await intents.query.run(map, {
      min: { x: 3, y: 1, z: 2 },
      max: { x: 4, y: 1, z: 2 }
    }), {
      cells: [{ x: 3, y: 1, z: 2, block: 1, layer: "Ground" }],
      truncated: false
    });
    assert.deepEqual(room.presence[VOXEL_BRUSH_PRESENCE_KEY], {
      position: { x: 3, y: 1, z: 0 },
      size: 1,
      pattern: "square"
    });
  });

  test("names blocks across blocksets added after opening, and refuses an ambiguous name", async() => {
    const { studio, map } = await openField();
    const rocks = await defineBlock(studio, "blocksets/rocks.blockset.json");
    await map.apply([blocksetAdded("rocks", 1, rocks.id)]);
    await map.settled();

    await assert.rejects(
      map.fillBox({ ...kGround, block: "stone" }),
      (error: unknown) => error instanceof UnknownBlockError && error.candidates.length === 2
    );
    await assert.rejects(map.fillBox({ ...kGround, block: 99 }), /no block 99/);
    await assert.rejects(map.fillBox({ ...kGround, block: 1, layer: "Sky" }), /no layer "Sky"/);
    await map.fillBox({ ...kGround, block: "rocks/stone" });
    await map.settled();

    const { blocks } = map.read();
    const rock = blocks.find(({ blockset }) => blockset === "rocks");
    assert.deepEqual(
      new Set(map.query(kGround).cells.map(({ block }) => block)),
      new Set([rock?.id])
    );
  });

  test("relinks a blockset pointed at another asset, and reports one it cannot open", async() => {
    const { studio, map } = await openField();
    const rocks = await defineBlock(studio, "blocksets/rocks.blockset.json");
    const gravel = await defineBlock(studio, "blocksets/gravel.blockset.json", "gravel");
    await map.apply([blocksetAdded("rocks", 1, rocks.id)]);
    await map.summary();

    await map.apply([
      { action: "blockset-removed", blocksetId: "rocks" },
      blocksetAdded("rocks", 1, gravel.id),
      blocksetAdded("lost", 2, "missing")
    ]);
    await map.settled();
    await map.fillBox({ ...kGround, block: "rocks/gravel" });

    const [, relinked, lost] = (await map.summary()).blocksets;
    assert.deepEqual(relinked, { id: "rocks", slot: 1, assetId: gravel.id, linked: true });
    assert.partialDeepStrictEqual(lost, { id: "lost", linked: false });
    assert.match(lost.error ?? "", /missing/);

    map.close();
    assert.ok(map.read().blocksets.every(({ linked }) => !linked));
  });

  test("adds layers on top or right above another, numbering a taken name", async() => {
    const { map } = await openField();

    await intents.addLayer.run(map, { name: "Sky" });
    const decor = await map.addLayer({ name: "Ground", above: "Ground" });
    await map.settled();

    assert.equal(decor.name, "Ground (1)");
    assert.deepEqual(
      map.read().layers.map(({ id, name, bounds }) => [id === decor.id, name, bounds]),
      [[false, "Sky", null], [true, "Ground (1)", null], [false, "Ground", null]]
    );
  });

  test("writes voxels by name, id or null, and reads one layer alone", async() => {
    const { map } = await openField();
    await map.addLayer({ name: "Sky" });
    const beside = { x: 1, y: 0, z: 0 };
    await map.writeVoxels([{ position: ORIGIN, block: 1 }], { layer: "Sky" });

    assert.equal(await map.writeVoxels([
      { position: ORIGIN, block: "stone" },
      { position: beside, block: 1 },
      { position: ORIGIN, block: null }
    ], { layer: "Ground" }), 3);
    await map.settled();

    assert.deepEqual(map.query(kGround).cells, [{ ...beside, block: 1, layer: "Ground" }]);
    assert.deepEqual(map.heightmap({ ...kGround, max: beside }).heights, [[null, 0]]);
  });

  test("truncates a query over too many cells", async() => {
    const { map } = await openField();
    const box = { min: ORIGIN, max: { x: MAX_QUERY_CELLS, y: 0, z: 0 } };
    await map.fillBox({ ...box, layer: "Ground", block: "stone" });

    const { cells, truncated } = map.query(box);

    assert.equal(cells.length, MAX_QUERY_CELLS);
    assert.equal(truncated, true);
  });
});

test("VoxelBox refuses fractional, inverted and oversized boxes", () => {
  for (const [max, message] of [
    [{ x: 0.5, y: 0, z: 0 }, /whole cells/],
    [{ x: 0, y: -1, z: 0 }, /min\.y is above/],
    [{ x: 999, y: 999, z: 1 }, /2000000 cells/]
  ] as const) {
    assert.throws(() => new VoxelBox({ min: ORIGIN, max }), message);
  }
  assert.equal(new VoxelBox({ min: ORIGIN, max: { x: 999, y: 999, z: 0 } }).cellCount, 1_000_000);
});
