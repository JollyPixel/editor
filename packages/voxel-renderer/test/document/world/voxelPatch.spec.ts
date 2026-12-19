// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  assertVoxelPatch,
  packVoxel,
  pickVoxelPatch,
  voxelPatchCellCount,
  voxelPatchPositions,
  voxelPatchWrites,
  VOXEL_ABSENT,
  VoxelPatchBuilder,
  VoxelWorld,
  type VoxelPatch
} from "../../../src/document/world/index.ts";
import { recordCommands } from "../../helpers/fakes.ts";
import { patchEntries, patchPartners } from "../../helpers/voxelPatch.ts";

// CONSTANTS
const kLayer = "Ground";
const kOrigin = { x: 0, y: 0, z: 0 };

describe("VoxelPatchBuilder", () => {
  it("stores each distinct voxel once and offsets from the previous cell", () => {
    const patch = new VoxelPatchBuilder()
      .push({ x: 10, y: 2, z: -4 }, packVoxel(7, 3))
      .push({ x: 11, y: 2, z: -4 }, packVoxel(7, 3))
      .push({ x: 11, y: 3, z: -5 }, VOXEL_ABSENT)
      .push({ x: 0, y: 0, z: 0 }, packVoxel(7, 3))
      .toPatch();

    assert.deepEqual(patch, {
      palette: [7, 3, 0, 0],
      cells: [
        10, 2, -4, 0,
        1, 0, 0, 0,
        0, 1, -1, 1,
        -11, -3, 5, 0
      ]
    });
  });

  it("lists a merged cell's second shape by cell and palette entry", () => {
    const builder = new VoxelPatchBuilder()
      .push(kOrigin, packVoxel(1, 0))
      .push({ x: 1, y: 0, z: 0 }, packVoxel(1, 0), packVoxel(2, 16))
      .push({ x: 2, y: 0, z: 0 }, VOXEL_ABSENT, packVoxel(2, 16));

    assert.equal(builder.cellCount, 3);
    assert.deepEqual(builder.toPatch(), {
      palette: [1, 0, 2, 16, 0, 0],
      cells: [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 2],
      partners: [1, 1]
    });
  });
});

describe("voxelPatchWrites", () => {
  it("yields absolute positions with packed voxels", () => {
    const patch: VoxelPatch = {
      palette: [0, 0, 5, 2, 6, 0],
      cells: [4, 0, 0, 1, 1, 1, 0, 0, -5, -1, 0, 1],
      partners: [2, 2]
    };

    assert.equal(voxelPatchCellCount(patch), 3);
    assert.deepEqual([...voxelPatchWrites(patch)], [
      {
        position: { x: 4, y: 0, z: 0 },
        packed: packVoxel(5, 2),
        partner: VOXEL_ABSENT
      },
      {
        position: { x: 5, y: 1, z: 0 },
        packed: VOXEL_ABSENT,
        partner: VOXEL_ABSENT
      },
      {
        position: kOrigin,
        packed: packVoxel(5, 2),
        partner: packVoxel(6, 0)
      }
    ]);
  });
});

describe("voxelPatchPositions", () => {
  it("yields the absolute position of each cell", () => {
    const patch = new VoxelPatchBuilder()
      .push({ x: 4, y: 0, z: 0 }, packVoxel(5, 2))
      .push({ x: 5, y: 1, z: 0 }, VOXEL_ABSENT)
      .push(kOrigin, packVoxel(5, 2), packVoxel(6, 0))
      .toPatch();

    assert.deepEqual([...voxelPatchPositions(patch)], [
      { x: 4, y: 0, z: 0 },
      { x: 5, y: 1, z: 0 },
      kOrigin
    ]);
  });
});

describe("assertVoxelPatch", () => {
  const kMalformed: [string, VoxelPatch][] = [
    ["a palette of odd length", { palette: [1], cells: [] }],
    ["a cell cut short", { palette: [1, 0], cells: [0, 0, 0] }],
    ["a cell outside the palette", { palette: [1, 0], cells: [0, 0, 0, 1] }],
    ["a fractional palette entry", { palette: [1, 0], cells: [0, 0, 0, 0.5] }],
    [
      "a partner cut short",
      { palette: [1, 0], cells: [0, 0, 0, 0], partners: [0] }
    ],
    [
      "a partner outside the cells",
      { palette: [1, 0], cells: [0, 0, 0, 0], partners: [1, 0] }
    ],
    [
      "a partner outside the palette",
      { palette: [1, 0], cells: [0, 0, 0, 0], partners: [0, 3] }
    ]
  ];

  for (const [name, patch] of kMalformed) {
    it(`rejects ${name}`, () => {
      assert.throws(() => assertVoxelPatch(patch), RangeError);
    });
  }
});

describe("pickVoxelPatch", () => {
  it("keeps the picked cells at their positions with their partners", () => {
    const patch = new VoxelPatchBuilder()
      .push({ x: 3, y: 0, z: 0 }, packVoxel(1, 0))
      .push({ x: 4, y: 0, z: 0 }, packVoxel(2, 0), packVoxel(3, 1))
      .push({ x: 9, y: 9, z: 9 }, VOXEL_ABSENT)
      .toPatch();

    const picked = pickVoxelPatch(patch, [2, 1]);

    assert.deepEqual(patchEntries(picked), [
      { x: 9, y: 9, z: 9, blockId: 0, transform: 0 },
      { x: 4, y: 0, z: 0, blockId: 2, transform: 0 }
    ]);
    assert.deepEqual(patchPartners(picked), [1, 3, 1]);
    assert.deepEqual(picked.palette, [0, 0, 2, 0, 3, 1]);
  });
});

describe("VoxelWorld voxel writes", () => {
  function makeWorld() {
    const world = new VoxelWorld(4);
    world.addLayer(kLayer);

    return {
      world,
      commands: recordCommands(world)
    };
  }

  it("emits a placed voxel as a patch", () => {
    const { world, commands } = makeWorld();

    world.placeVoxel(kLayer, {
      position: { x: 2, y: 1, z: 0 },
      blockId: 3,
      rotation: 1
    });

    assert.deepEqual(commands, [
      {
        action: "voxels-patched",
        layerId: world.findLayer(kLayer)?.id,
        metadata: {
          palette: [3, 1],
          cells: [2, 1, 0, 0]
        }
      }
    ]);
  });

  it("emits a bulk write as one patch that resolves merged cells", () => {
    const { world, commands } = makeWorld();
    world.placeVoxel(kLayer, { position: kOrigin, blockId: 1 });
    commands.length = 0;

    world.placeVoxelBulk(kLayer, [
      { position: kOrigin, blockId: 2, merge: true },
      { position: { x: 1, y: 0, z: 0 }, blockId: 2, merge: true }
    ]);

    assert.equal(commands.length, 1);
    const [command] = commands;
    assert.equal(command.action, "voxels-patched");
    assert.deepEqual(patchEntries(command.metadata), [
      { x: 0, y: 0, z: 0, blockId: 1, transform: 0 },
      { x: 1, y: 0, z: 0, blockId: 2, transform: 0 }
    ]);
    assert.deepEqual(patchPartners(command.metadata), [0, 2, 0]);
  });

  it("emits removals as air cells and nothing for an empty write", () => {
    const { world, commands } = makeWorld();
    world.placeVoxel(kLayer, { position: kOrigin, blockId: 1 });
    commands.length = 0;

    world.removeVoxelBulk(kLayer, [{ position: kOrigin }]);
    world.removeVoxel(kLayer, { position: { x: 5, y: 0, z: 0 } });
    world.placeVoxelBulk(kLayer, []);

    assert.deepEqual(
      commands.map((command) => command.action === "voxels-patched" &&
        patchEntries(command.metadata)),
      [
        [{ x: 0, y: 0, z: 0, blockId: 0, transform: 0 }],
        [{ x: 5, y: 0, z: 0, blockId: 0, transform: 0 }]
      ]
    );
    assert.equal(world.voxelAt(kOrigin), undefined);
  });

  it("emits a translated layer's new position", () => {
    const { world, commands } = makeWorld();
    world.placeLayer(kLayer, { x: 2, y: 0, z: 0 });
    commands.length = 0;

    world.translateLayer(kLayer, { x: 3, y: 1, z: 0 });

    assert.deepEqual(commands, [
      {
        action: "position-updated",
        layerId: world.findLayer(kLayer)?.id,
        metadata: { position: { x: 5, y: 1, z: 0 } }
      }
    ]);
  });
});
