// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelTransform,
  type VoxelTransformOptions
} from "../../../src/document/geometry/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  CUBE_ID as kCube,
  RAMP_ID as kRamp,
  STAIR_ID as kStair
} from "../../helpers/ids.ts";
import {
  buildChunk,
  makeMeshFixture,
  place,
  type MeshFixture,
  type Vec3Tuple
} from "../../helpers/meshFixture.ts";

// CONSTANTS
const kGlass = 10;
const kCullingGlass = 11;
const kOtherCullingGlass = 12;
const kFrontGlass = 13;
const kKeptStone = 14;
const kCutout = 15;
const kGlassRamp = 16;
const kSlabBottom = 17;
const kSlabTop = 18;
const kGlassSlab = 19;
const kCullingGlassSlab = 20;
const kGlassSlabTop = 21;
const kPole = 22;
const kBlocks = [
  makeBlockDef(kGlass, "cube", { alphaMode: "blend" }),
  makeBlockDef(kCullingGlass, "cube", { alphaMode: "blend", cullCoveredFaces: true }),
  makeBlockDef(kOtherCullingGlass, "cube", { alphaMode: "blend", cullCoveredFaces: true }),
  makeBlockDef(kFrontGlass, "cube", { alphaMode: "blend", side: "front", cullCoveredFaces: false }),
  makeBlockDef(kKeptStone, "cube", { cullCoveredFaces: false }),
  makeBlockDef(kCutout, "cube", { alphaMode: "mask" }),
  makeBlockDef(kGlassRamp, "ramp", { alphaMode: "blend" }),
  makeBlockDef(kSlabBottom, "slabBottom"),
  makeBlockDef(kSlabTop, "slabTop"),
  makeBlockDef(kGlassSlab, "slabBottom", { alphaMode: "blend", cullCoveredFaces: false }),
  makeBlockDef(kCullingGlassSlab, "slabBottom", { alphaMode: "blend", cullCoveredFaces: true }),
  makeBlockDef(kGlassSlabTop, "slabTop", { alphaMode: "blend" }),
  makeBlockDef(kPole, "poleY")
];
const kRight: Vec3Tuple = [1, 0, 0];
const kLeft: Vec3Tuple = [-1, 0, 0];
const kUp: Vec3Tuple = [0, 1, 0];
const kFront: Vec3Tuple = [0, 0, 1];

type Block = [blockId: number, transform?: VoxelTransformOptions];

function turned(
  rotation: number
): VoxelTransformOptions {
  return { rotation };
}

function makeFixture(): MeshFixture {
  return makeMeshFixture({ blocks: kBlocks });
}

function build(
  fixture: MeshFixture
): [faces: number, culled: number] {
  buildChunk(fixture);
  const { faces, culledFaces } = fixture.builder.stats;

  return [faces, culledFaces];
}

function buildPair(
  first: Block,
  offset: Vec3Tuple,
  second: Block
): [faces: number, culled: number] {
  const fixture = makeFixture();
  place(fixture, [0, 0, 0], first[0], VoxelTransform.pack(first[1]));
  place(fixture, offset, second[0], VoxelTransform.pack(second[1]));

  return build(fixture);
}

describe("VoxelMeshBuilder culling", () => {
  it("drops a face only where the touching block hides it", () => {
    const cases: [name: string, Block, Vec3Tuple, Block, faces: number, culled: number][] = [
      ["opaque blocks hide each other", [kCube], kRight, [kCube], 10, 2],
      ["a solid face shows through a blended block", [kCube], kRight, [kCullingGlass], 11, 1],
      ["a culling blended block hides itself", [kCullingGlass], kRight, [kCullingGlass], 10, 2],
      ["two blended blocks keep their boundary", [kCullingGlass], kRight, [kOtherCullingGlass], 12, 0],
      ["a blended block keeps covered faces by default", [kGlass], kRight, [kGlass], 12, 0],
      ["even those an opaque block covers", [kCube], kRight, [kGlass], 12, 0],
      ["but not the front side nothing could show", [kCube], kRight, [kFrontGlass], 11, 1],
      ["an opaque block can keep its covered faces", [kKeptStone], kRight, [kKeptStone], 12, 0],
      ["a ramp turned by 2 hides with its back wall", [kCube], kFront, [kRamp, turned(2)], 9, 2],
      ["a ramp hides nothing with its open front", [kCube], kFront, [kRamp], 11, 0],
      ["nor turned by 1 toward -X", [kCube], kRight, [kRamp, turned(1)], 11, 0],
      ["but does turned by 3", [kCube], kRight, [kRamp, turned(3)], 9, 2],
      ["and from the chunk on -X turned by 1", [kCube], kLeft, [kRamp, turned(1)], 5, 1],
      ["a stair hides nothing with its partial front", [kCube], kRight, [kStair, turned(1)], 15, 1],
      ["a ramp slope stays under a cube", [kRamp], kUp, [kCube], 11, 0],
      ["a bottom slab keeps its top", [kSlabBottom], kUp, [kCube], 12, 0],
      ["a top slab keeps its bottom", [kCube], kUp, [kSlabTop], 12, 0],
      ["a stair keeps its lower tread only", [kStair], kUp, [kCube], 15, 1],
      ["a pole keeps its sides", [kPole], kRight, [kCube], 12, 0],
      ["two ramps hide their shared triangles", [kRamp], kRight, [kRamp], 8, 2],
      ["mirrored ones overlap only in part", [kRamp, turned(2)], kRight, [kRamp], 10, 0],
      ["a blended ramp hides no opaque triangle", [kRamp], kRight, [kGlassRamp], 10, 0],
      ["two stairs hide their shared steps", [kStair], kRight, [kStair], 16, 4],
      ["also upside down", [kStair, { flipY: true }], kRight, [kStair, { flipY: true }], 16, 4],
      ["a stair hides the ramp triangle it contains", [kStair], kRight, [kRamp], 14, 1]
    ];
    for (const [name, first, offset, second, ...expected] of cases) {
      assert.deepEqual(buildPair(first, offset, second), expected, name);
    }
  });

  it("keeps the gap between stacked blended slabs, whatever their transform", () => {
    for (const slab of [kGlassSlab, kCullingGlassSlab]) {
      for (const transform of [{}, turned(1), { flipX: true }, { rotation: 1, flipX: true }]) {
        assert.deepEqual(
          buildPair([slab, transform], kUp, [slab, transform]),
          [12, 0],
          `${slab} ${JSON.stringify(transform)}`
        );
      }
    }
  });

  it("hides a face behind the first voxel of the next chunk on either side", () => {
    for (const [x, neighbourX] of [[3, 4], [0, -1]]) {
      const fixture = makeFixture();
      place(fixture, [x, 0, 0]);
      place(fixture, [neighbourX, 0, 0]);
      assert.deepEqual(build(fixture), [5, 1], `x=${neighbourX}`);
    }
  });

  it("culls a flipped stair like the rotation it mirrors", () => {
    const equivalents: [VoxelTransformOptions, VoxelTransformOptions][] = [
      [{ flipZ: true }, turned(2)],
      [{ flipX: true }, {}],
      [{ flipX: true, flipZ: true, flipY: true }, { rotation: 2, flipY: true }]
    ];
    const neighbours: Vec3Tuple[] = [[2, 1, 1], [0, 1, 1], [1, 2, 1], [1, 0, 1], [1, 1, 2], [1, 1, 0]];
    function measure(
      transform: VoxelTransformOptions,
      neighbour: Vec3Tuple
    ) {
      const fixture = makeFixture();
      place(fixture, [1, 1, 1], kStair, VoxelTransform.pack(transform));
      place(fixture, neighbour);

      return build(fixture);
    }
    for (const [flipped, rotated] of equivalents) {
      for (const neighbour of neighbours) {
        assert.deepEqual(
          measure(flipped, neighbour),
          measure(rotated, neighbour),
          `${JSON.stringify(flipped)} next to ${neighbour}`
        );
      }
    }
  });
});

describe("VoxelMeshBuilder surfaces", () => {
  it("splits faces by surface, with front sides on a boundary seen from both", () => {
    const cases: [blockIds: number[], surfaces: Record<string, number>][] = [
      [[kCube, kCube], { "opaque front": 10 }],
      [[kCube, kGlass], { "opaque front": 6, "blend double": 6 }],
      [[kGlass, kGlass, kGlass], { "blend double": 14, "blend front": 4 }]
    ];
    for (const [blockIds, expected] of cases) {
      const fixture = makeFixture();
      blockIds.forEach((blockId, x) => place(fixture, [x, 0, 0], blockId));
      const surfaces = Object.fromEntries(Array.from(
        buildChunk(fixture),
        ([{ surface }, { faceCount }]) => [`${surface.alphaMode} ${surface.side}`, faceCount]
      ));
      assert.deepEqual(surfaces, expected);
    }
  });
});

describe("VoxelMeshBuilder layers", () => {
  it("hides faces behind another layer, even off its chunk grid", () => {
    const fixture = makeFixture();
    const shifted = fixture.world.addLayer("shifted");
    shifted.position = { x: 2, y: 0, z: 0 };
    place(fixture, [0, 0, 0]);
    place(shifted, [5, 0, 0]);
    assert.deepEqual(build(fixture), [6, 0]);
    place(shifted, [1, 0, 0]);
    assert.deepEqual(build(fixture), [5, 1]);
    place(fixture, [0, 0, 0], kGlass);
    assert.deepEqual(build(fixture), [6, 0]);
  });

  it("hides a voxel under an opaque one, or any one of a replacing layer", () => {
    for (const [blockId, hidden] of [[kCube, 1], [kCutout, 0], [kGlass, 0]]) {
      const fixture = makeFixture();
      const { stats } = fixture.builder;
      place(fixture, [0, 0, 0]);
      place(fixture.world.addLayer("upper"), [0, 0, 0], blockId);
      build(fixture);
      assert.deepEqual([stats.voxels, stats.hiddenVoxels], [1, hidden], `block ${blockId}`);
      assert.equal(stats.faces, hidden === 1 ? 0 : 6);
      fixture.world.updateLayer("upper", { compositing: "replace" });
      assert.deepEqual(build(fixture), [0, 0], `block ${blockId}`);
    }
  });
});

describe("VoxelMeshBuilder merged cells", () => {
  it("drops the faces inside a pair that fills its cell, unless seen through", () => {
    const cases: [name: string, partner: number, neighbour: Vec3Tuple | null, faces: number][] = [
      ["an opaque pair", kSlabTop, null, 10],
      ["a blended half", kGlassSlabTop, null, 11],
      ["a pair that leaves a gap", kRamp, null, 6 + 5],
      ["a neighbour behind an opaque pair", kSlabTop, [2, 1, 1], 10 - 2 + 5],
      ["a neighbour behind a blended half", kGlassSlabTop, [2, 1, 1], 11 - 1 + 6]
    ];
    for (const [name, partner, neighbour, faces] of cases) {
      const fixture = makeFixture();
      fixture.layer.writeVoxelAt({ x: 1, y: 1, z: 1 }, {
        blockId: kSlabBottom,
        transform: 0,
        partner: { blockId: partner, transform: 0 }
      });
      if (neighbour !== null) {
        place(fixture, neighbour);
      }
      assert.equal(build(fixture)[0], faces, name);
    }
  });

  it("drops the slope shared by two ramps turned together", () => {
    const fixture = makeFixture();
    const quarter = new VoxelTransform({ rotation: 1 });
    const upsideDown = new VoxelTransform({ rotation: 2, flipY: true });
    fixture.layer.writeVoxelAt({ x: 1, y: 1, z: 1 }, {
      blockId: kRamp,
      transform: quarter.packed,
      partner: {
        blockId: kRamp,
        transform: upsideDown.followedBy(quarter).packed
      }
    });
    assert.equal(build(fixture)[0], 5 + 5 - 2);
  });
});
