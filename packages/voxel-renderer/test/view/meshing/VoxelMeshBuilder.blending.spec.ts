// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { BlendGroupJSON } from "../../../src/document/materials/index.ts";
import { BLEND_PATTERN_CODES } from "../../../src/view/meshing/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  buildChunk,
  makeMeshFixture,
  place,
  type MeshFixture,
  type Vec3Tuple
} from "../../helpers/meshFixture.ts";
import { pulledFaces } from "../../helpers/pulledFaces.ts";

// CONSTANTS
const kGrass = 10;
const kDirt = 11;
const kMoss = 12;
const kUngrouped = 13;
const kUnknownGroup = 14;
const kTiles = new Map([
  [kGrass, "grass"],
  [kDirt, "dirt"],
  [kMoss, "moss"]
]);
const kGroups: BlendGroupJSON[] = [
  { id: "grass", width: 3 },
  { id: "dirt", pattern: "bayer" }
];
const kOffsets = ["+x", "-x", "+z", "-z", "+x+z", "+x-z", "-x+z", "-x-z"];
const kShared = {
  "0,0,0 top": "+x dirt 0.5",
  "0,0,0 bottom": "+x dirt 0.5",
  "1,0,0 top": "-x grass 0.5",
  "1,0,0 bottom": "-x grass 0.5"
};

function makeFixture(
  voxels: [Vec3Tuple, number][],
  blendGroups = kGroups
): MeshFixture {
  function tile(
    blockId: number
  ) {
    return { col: blockId - kGrass + 1, row: 0 };
  }
  const fixture = makeMeshFixture({
    chunkSize: 8,
    blendGroups,
    blocks: [
      makeBlockDef(kGrass, "cube", { defaultTexture: tile(kGrass), blendGroup: "grass" }),
      makeBlockDef(kDirt, "cube", { defaultTexture: tile(kDirt), blendGroup: "dirt" }),
      makeBlockDef(kMoss, "cube", { defaultTexture: tile(kMoss), blendGroup: "grass" }),
      makeBlockDef(kUngrouped, "cube"),
      makeBlockDef(kUnknownGroup, "cube", { blendGroup: "unknown" })
    ]
  });
  for (const [position, blockId] of voxels) {
    place(fixture, position, blockId);
  }

  return fixture;
}

function blendedGeometries(
  fixture: MeshFixture
) {
  return [...buildChunk(fixture)]
    .filter(([key]) => key.blended)
    .map(([, geometry]) => geometry);
}

function readBlends(
  fixture: MeshFixture
): Record<string, string> {
  const atlas = fixture.atlases.requireLoadedAtlas();
  const names = new Map(Array.from(kTiles, ([blockId, name]) => {
    const { offsetU, offsetV, scaleU, scaleV } = atlas.computeTileUvRegion(blockId - kGrass + 1, 0);
    const region = [offsetU, offsetV, scaleU, scaleV]
      .map((value) => Math.round(Math.fround(value) * 65535));

    return [String(region), name];
  }));

  return Object.fromEntries(
    blendedGeometries(fixture)
      .flatMap(pulledFaces)
      .map(({ cell, normal, neighbours }) => [
        `${cell} ${normal[1] > 0 ? "top" : "bottom"}`,
        neighbours
          .flatMap((entry, index) => (entry === null ?
            [] :
            `${kOffsets[index]} ${names.get(String(entry.region))} ${entry.strength}`))
          .join(", ")
      ])
  );
}

describe("VoxelMeshBuilder tile blending", () => {
  it("bleeds a neighbour's tile onto top and bottom faces by its group's rules", () => {
    const cases: [
      name: string,
      neighbours: [Vec3Tuple, number][],
      expected: Record<string, string>,
      groups?: BlendGroupJSON[]
    ][] = [
      ["an equal group", [[[1, 0, 0], kDirt]], kShared],
      ["across a corner only", [[[1, 0, 1], kDirt]], {
        "0,0,0 top": "+x+z dirt 0.5",
        "0,0,0 bottom": "+x+z dirt 0.5",
        "1,0,1 top": "-x-z grass 0.5",
        "1,0,1 bottom": "-x-z grass 0.5"
      }],
      ["the same group", [[[1, 0, 0], kMoss]], {}],
      ["no group", [[[1, 0, 0], kUngrouped]], {}],
      ["an unknown group", [[[1, 0, 0], kUnknownGroup]], {}],
      ["an excluded group", [[[1, 0, 0], kDirt]], {}, [
        { id: "grass", exclude: ["dirt"] },
        { id: "dirt" }
      ]],
      ["a lower priority", [[[1, 0, 0], kDirt]], {
        "1,0,0 top": "-x grass 1",
        "1,0,0 bottom": "-x grass 1"
      }, [{ id: "grass", priority: 1 }, { id: "dirt" }]],
      ["a covered top", [[[1, 0, 0], kDirt], [[1, 1, 0], kUngrouped]], {
        "0,0,0 bottom": "+x dirt 0.5",
        "1,0,0 bottom": "-x grass 0.5"
      }]
    ];
    for (const [name, neighbours, expected, groups] of cases) {
      const fixture = makeFixture([[[0, 0, 0], kGrass], ...neighbours], groups);
      assert.deepEqual(readBlends(fixture), expected, name);
    }
  });

  it("follows a change of the groups", () => {
    const fixture = makeFixture([[[0, 0, 0], kGrass], [[1, 0, 0], kDirt]]);
    assert.deepEqual(readBlends(fixture), kShared);
    fixture.blockRegistry.register(makeBlockDef(kDirt, "cube"));
    assert.deepEqual(readBlends(fixture), {});
  });

  it("stores the bleeding group's width, pattern and edge side", () => {
    const fixture = makeFixture([[[0, 0, 0], kGrass], [[1, 0, 0], kDirt]]);
    const entries = blendedGeometries(fixture)
      .flatMap(pulledFaces)
      .flatMap(({ neighbours }) => neighbours)
      .flatMap((entry) => (entry === null ? [] : `${entry.width}:${entry.pattern}:${entry.inverted}`));
    assert.deepEqual(new Set(entries), new Set([
      `8:${BLEND_PATTERN_CODES.bayer}:false`,
      `3:${BLEND_PATTERN_CODES.noise}:true`
    ]));
  });

  it("keeps sides and unblended tops apart, reading corners from either layout", () => {
    const fixture = makeFixture([
      [[0, 0, 0], kGrass],
      [[1, 0, 0], kDirt],
      [[5, 0, 5], kUngrouped]
    ]);
    const [blended] = blendedGeometries(fixture);
    assert.equal(blended.faceCount, 4);
    assert.equal(fixture.builder.stats.faces, 4 + 3 + 3 + 6);
    const corners = blended.toIndexedGeometry();
    corners.computeBoundingBox();
    assert.deepEqual(corners.boundingBox?.min.toArray(), [0, 0, 0]);
    assert.deepEqual(corners.boundingBox?.max.toArray(), [2, 1, 1]);
  });
});
