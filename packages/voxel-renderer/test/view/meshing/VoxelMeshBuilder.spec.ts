// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { BlockDefinition } from "../../../src/document/blocks/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { RAMP_ID } from "../../helpers/ids.ts";
import {
  buildChunk,
  firstGeometry,
  makeMeshFixture,
  place,
  type MeshFixture,
  type Vec3Tuple
} from "../../helpers/meshFixture.ts";
import { expandPulled } from "../../helpers/pulledFaces.ts";

// CONSTANTS
const kUnorm16Step = 1 / 65535;

function vertices(
  fixture: MeshFixture,
  chunkCoords?: Vec3Tuple
) {
  const geometry = expandPulled(firstGeometry(fixture, chunkCoords));
  const [positions, normals, uvs] = ["position", "normal", "uv"]
    .map((name) => geometry.getAttribute(name));

  return Array.from({ length: positions.count }, (_, index) => {
    return {
      position: [positions.getX(index), positions.getY(index), positions.getZ(index)],
      normal: [normals.getX(index), normals.getY(index), normals.getZ(index)],
      uv: [uvs.getX(index), uvs.getY(index)]
    };
  });
}

function assertClose(
  actual: number,
  expected: number
): void {
  assert.ok(Math.abs(actual - expected) <= kUnorm16Step, `${actual} is not ${expected}`);
}

describe("VoxelMeshBuilder geometry", () => {
  it("gives each chunk its own faces, in chunk space with exact normals and tile corners", () => {
    const fixture = makeMeshFixture();
    place(fixture, [0, 0, 0]);
    place(fixture, [4, 0, 0]);
    const { offsetU, offsetV, scaleU, scaleV } = fixture.atlases
      .requireLoadedAtlas()
      .computeTileUvRegion(0, 0);
    for (const chunkCoords of [[0, 0, 0], [1, 0, 0]] satisfies Vec3Tuple[]) {
      const cube = vertices(fixture, chunkCoords);
      assert.equal(cube.length, 24);
      const corners = new Set(cube.map(({ position }) => String(position)));
      assert.equal(corners.size, 8);
      for (const { position, normal, uv: [u, v] } of cube) {
        assert.ok(position.every((value) => value === 0 || value === 1));
        assert.deepEqual(normal.map(Math.abs).sort(), [0, 0, 1]);
        assertClose(u, u < offsetU + (scaleU / 2) ? offsetU : offsetU + scaleU);
        assertClose(v, v < offsetV + (scaleV / 2) ? offsetV : offsetV + scaleV);
      }
    }
  });

  it("samples a ramp slope over its true length only when it owns a tile", () => {
    function slopeVs(
      overrides: Partial<BlockDefinition>
    ): number[] {
      const fixture = makeMeshFixture({ blocks: [makeBlockDef(10, "ramp", overrides)] });
      place(fixture, [0, 0, 0], 10);

      return vertices(fixture)
        .filter(({ normal }) => normal[1] > 0 && normal[2] < 0)
        .map(({ uv }) => uv[1]);
    }
    const atlas = makeMeshFixture().atlases.requireLoadedAtlas();
    assertClose(Math.min(...slopeVs({})), atlas.computeTileUvRegion(0, 0).offsetV);
    const owned = slopeVs({ faceTextures: { top: { col: 1, row: 0 } } });
    const tall = atlas.computeTileUvRegion(1, 0, undefined, { u: 1, v: Math.SQRT2 });
    assertClose(Math.min(...owned), tall.offsetV);
    assertClose(Math.max(...owned), tall.offsetV + tall.scaleV);
  });

  it("pads a triangle into a quad whose second half is degenerate", () => {
    const fixture = makeMeshFixture();
    place(fixture, [0, 0, 0], RAMP_ID);
    const ramp = vertices(fixture);
    const padded = ramp.filter(({ position }, index) => (
      index % 4 === 3 && String(position) === String(ramp[index - 1].position)
    ));
    assert.equal(padded.length, 2);
    assert.equal(fixture.builder.stats.triangles, (ramp.length / 2) - 2);
  });

  it("picks up a block registered, or a tile size declared, after a build", () => {
    const fixture = makeMeshFixture();
    place(fixture, [0, 0, 0], 99);
    assert.equal(buildChunk(fixture).size, 0);
    fixture.blockRegistry.register(makeBlockDef(99, "cube"));
    const before = vertices(fixture);
    assert.equal(before.length, 24);
    fixture.atlases.blocksets.declare({ id: "atlas", src: "/atlas.png", tileSize: 8 });
    fixture.atlases.syncAtlases();
    assert.notDeepEqual(vertices(fixture)[1].uv, before[1].uv);
  });

  it("counts what it built, starting over for each chunk", () => {
    const fixture = makeMeshFixture();
    const { stats } = fixture.builder;
    place(fixture, [0, 0, 0]);
    buildChunk(fixture);
    assert.ok(stats.buildTimeMs > 0);
    assert.deepEqual({ ...stats, buildTimeMs: 0 }, {
      voxels: 1,
      hiddenVoxels: 0,
      faces: 6,
      culledFaces: 0,
      vertices: 24,
      triangles: 12,
      geometries: 1,
      bytesPerVertex: 8 / 4,
      bytes: (6 * 8) + (4 * 3 * 4 * 2) + (6 * 2),
      buildTimeMs: 0
    });
    assert.equal(stats.facesPerSolidVoxel, 6);
    fixture.layer.ensureChunk(2, 0, 0);
    assert.equal(buildChunk(fixture, [2, 0, 0]).size, 0);
    assert.deepEqual([stats.faces, stats.vertices, stats.facesPerSolidVoxel], [0, 0, 0]);
  });
});
