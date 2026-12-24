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

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kStone = packVoxel(7, 3);
const kWood = packVoxel(2, 16);
const kWrites = [
  { position: { x: 10, y: 2, z: -4 }, packed: kStone, partner: VOXEL_ABSENT },
  { position: { x: 11, y: 2, z: -4 }, packed: kStone, partner: kWood },
  { position: { x: 11, y: 3, z: -5 }, packed: VOXEL_ABSENT, partner: VOXEL_ABSENT },
  { position: kOrigin, packed: kStone, partner: VOXEL_ABSENT }
];

function buildPatch(): VoxelPatch {
  const builder = new VoxelPatchBuilder();
  for (const { position, packed, partner } of kWrites) {
    builder.push(position, packed, partner);
  }

  return builder.toPatch();
}

describe("voxel patches", () => {
  it("store each distinct voxel once and offset from the previous cell", () => {
    const patch = buildPatch();
    assert.deepEqual(patch, {
      palette: [7, 3, 2, 16, 0, 0],
      cells: [
        10, 2, -4, 0,
        1, 0, 0, 0,
        0, 1, -1, 2,
        -11, -3, 5, 0
      ],
      partners: [1, 1]
    });
    assert.equal(voxelPatchCellCount(patch), 4);
    assert.deepEqual([...voxelPatchWrites(patch)], kWrites);
    assert.deepEqual([...voxelPatchPositions(patch)], kWrites.map(({ position }) => position));
  });

  it("omit partners when no cell is merged, air never being", () => {
    const patch = new VoxelPatchBuilder().push(kOrigin, VOXEL_ABSENT, kWood).toPatch();
    assert.deepEqual(patch, { palette: [0, 0], cells: [0, 0, 0, 0] });
  });

  it("keep the picked cells at their positions with their partners", () => {
    assert.deepEqual(
      [...voxelPatchWrites(pickVoxelPatch(buildPatch(), [2, 1]))],
      [kWrites[2], kWrites[1]]
    );
  });

  it("are rejected when malformed", () => {
    const cell = { palette: [1, 0], cells: [0, 0, 0, 0] };
    const cases: [reason: RegExp, patch: VoxelPatch][] = [
      [/palette length 1 is not/, { palette: [1], cells: [] }],
      [/cells length 3 is not/, { palette: [1, 0], cells: [0, 0, 0] }],
      [/no entry 1\./, { palette: [1, 0], cells: [0, 0, 0, 1] }],
      [/no entry -1\./, { palette: [1, 0], cells: [0, 0, 0, -1] }],
      [/no entry 0\.5\./, { palette: [1, 0], cells: [0, 0, 0, 0.5] }],
      [/partners length 1 is not/, { ...cell, partners: [0] }],
      [/targets cell 1,/, { ...cell, partners: [1, 0] }],
      [/targets cell 0,/, { ...cell, palette: [0, 0], partners: [0, 0] }],
      [/no entry 3\./, { ...cell, partners: [0, 3] }]
    ];
    for (const [reason, patch] of cases) {
      assert.throws(
        () => assertVoxelPatch(patch),
        (error) => error instanceof RangeError && reason.test(error.message),
        `${reason}`
      );
    }
    assertVoxelPatch(buildPatch());
  });
});

describe("VoxelWorld voxel writes", () => {
  it("emit one patch each, resolving merged cells", () => {
    const world = new VoxelWorld(4);
    const { id: layerId } = world.addLayer("Ground");
    const commands = recordCommands(world);
    const next = { x: 1, y: 0, z: 0 };
    world.placeVoxel("Ground", { position: kOrigin, blockId: 1, rotation: 1 });
    world.placeVoxelBulk("Ground", [
      { position: kOrigin, blockId: 2, merge: true },
      { position: next, blockId: 2, merge: true }
    ]);
    world.removeVoxelBulk("Ground", [{ position: kOrigin }]);
    world.removeVoxel("Ground", { position: { x: 5, y: 0, z: 0 } });
    world.placeVoxelBulk("Ground", []);
    assert.deepEqual(commands, [
      { palette: [1, 1], cells: [0, 0, 0, 0] },
      { palette: [1, 1, 2, 0], cells: [0, 0, 0, 0, 1, 0, 0, 1], partners: [0, 1] },
      { palette: [0, 0], cells: [0, 0, 0, 0] },
      { palette: [0, 0], cells: [5, 0, 0, 0] }
    ].map((metadata) => {
      return { action: "voxels-patched", layerId, metadata };
    }));
    assert.equal(world.voxelAt(kOrigin), undefined);
    assert.equal(world.voxelAt(next)?.blockId, 2);
  });
});
