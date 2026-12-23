// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  aoCornerLevel,
  aoVertexByte,
  packAoCorners,
  AO_UNOCCLUDED
} from "../../../src/view/meshing/ambientOcclusion.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { CUBE_ID } from "../../helpers/ids.ts";
import {
  buildChunk,
  makeMeshFixture,
  place,
  type Vec3Tuple
} from "../../helpers/meshFixture.ts";
import { expandPulled } from "../../helpers/pulledFaces.ts";

// CONSTANTS
const kCutout = 6;
const kSlab = 7;
const kLit = 127;
const kOneSide = 85;
const kUnwindowedChunkSize = 128;

describe("ambient occlusion corner rule", () => {
  it("drops one level per occluder and darkens fully between two sides", () => {
    for (const [side1, side2, corner, level] of [
      [false, false, false, 3],
      [true, false, false, 2],
      [false, false, true, 2],
      [true, false, true, 1],
      [true, true, false, 0],
      [true, true, true, 0]
    ] as const) {
      assert.equal(aoCornerLevel(side1, side2, corner), level, `${side1} ${side2} ${corner}`);
    }
  });

  it("interpolates packed corners bilinearly into a normal byte", () => {
    const corners = packAoCorners(0, 3, 3, 3);
    for (const [u, v, byte] of [[0, 0, 0], [1, 0, kLit], [0.5, 0, 64], [0.5, 0.5, 95]]) {
      assert.equal(aoVertexByte(corners, u, v), byte, `${u} ${v}`);
    }
    assert.equal(aoVertexByte(AO_UNOCCLUDED, 0.3, 0.7), kLit);
  });
});

describe("ambient occlusion baking", () => {
  it("shades each corner of a face from the voxels around it", () => {
    const cases: [
      name: string,
      voxels: [Vec3Tuple, number?][],
      shades: Record<string, number>,
      axis?: number,
      chunkSize?: number
    ][] = [
      ["one side", [[[1, 0, 1]], [[2, 1, 1]]], {
        "2,1,1": kOneSide,
        "2,1,2": kOneSide,
        "1,1,1": kLit,
        "1,1,2": kLit
      }],
      ...[undefined, kUnwindowedChunkSize].map((chunkSize): typeof cases[number] => [
        `two sides, chunk size ${chunkSize}`,
        [[[1, 0, 1]], [[2, 1, 1]], [[1, 1, 2]]],
        { "2,1,2": 0, "2,1,1": kOneSide, "1,1,2": kOneSide, "1,1,1": kLit },
        1,
        chunkSize
      ]),
      ["a cutout", [[[1, 0, 1]], [[2, 1, 1], kCutout]], {
        "2,1,1": kLit,
        "2,1,2": kLit
      }],
      ["opposite corners", [[[1, 0, 1]], [[2, 1, 2]], [[0, 1, 0]]], {
        "2,1,2": kOneSide,
        "1,1,1": kOneSide
      }],
      ["a corner in another chunk", [[[3, 0, 3]], [[4, 1, 4]]], {
        "4,1,4": kOneSide,
        "3,1,3": kLit
      }],
      ["a partial face", [[[1, 0, 1], kSlab], [[2, 1, 1]]], {
        "2,0,1": kLit,
        "2,0.5,1": 106
      }, 0]
    ];
    for (const [name, voxels, expected, axis = 1, chunkSize] of cases) {
      const fixture = makeMeshFixture({
        ambientOcclusion: true,
        chunkSize,
        blocks: [
          makeBlockDef(kCutout, "cube", { alphaMode: "mask", alphaCutoff: 0.5 }),
          makeBlockDef(kSlab, "slabBottom")
        ]
      });
      for (const [position, blockId = CUBE_ID] of voxels) {
        place(fixture, position, blockId);
      }
      const shades: Record<string, number> = {};
      for (const geometry of [...buildChunk(fixture).values()].map(expandPulled)) {
        const positions = geometry.getAttribute("position");
        const normals = geometry.getAttribute("normal").array;
        for (let index = 0; index < positions.count; index++) {
          const [shade] = normals.slice((index * 4) + 3);
          if (normals[(index * 4) + axis] === kLit) {
            const corner = [positions.getX(index), positions.getY(index), positions.getZ(index)];
            shades[String(corner)] = shade;
          }
          if (index % 4 === 0) {
            const [a, b, c, d] = [3, 7, 11, 15].map((offset) => normals[(index * 4) + offset]);
            assert.ok(a + c >= b + d, `${name}: quad split along its darker diagonal`);
          }
        }
      }
      for (const [corner, shade] of Object.entries(expected)) {
        assert.equal(shades[corner], shade, `${name} at ${corner}`);
      }
    }
  });
});
