// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  FACE_REGIONS_PER_ROW,
  FACE_TEMPLATE_LAYOUT,
  FACE_TEMPLATE_TEXELS,
  FACE_TEMPLATES_PER_ROW,
  FaceDirectionRanges,
  FaceRangeRecords,
  FaceRegionTable,
  FaceTemplateTable
} from "../../../../src/view/meshing/index.ts";
import type { BlockVariantFace } from "../../../../src/view/meshing/variants/types.ts";

// CONSTANTS
const kRegion = { offsetU: 0.25, offsetV: 0.5, scaleU: 1 / 3, scaleV: 0.125 };
const kCorners = [[0, 0], [1, 0], [1, 1], [0, 1]];

function readTexels(
  table: FaceRegionTable | FaceTemplateTable,
  texel: number,
  count = 1
): number[] {
  const { data } = table.texture.image;
  assert.ok(data instanceof Float32Array);

  return Array.from(data.subarray(texel * 4, (texel + count) * 4));
}

function makeFace(
  x: number,
  overrides: Partial<BlockVariantFace> = {}
): BlockVariantFace {
  const { vertexCount = 4 } = overrides;
  const corners = kCorners.slice(0, vertexCount);

  return {
    cull: 5,
    slot: 0,
    vertexCount,
    indexCount: vertexCount === 4 ? 6 : 3,
    positions: new Float32Array(corners.flatMap(([px, py]) => [px + x, py, 0])),
    uvs: new Uint16Array(corners.flat().map((value) => value * 65535)),
    region: new Uint16Array([0, 0, 65535, 65535]),
    regionId: 0,
    full: vertexCount === 4,
    splittable: false,
    normalX: 0,
    normalY: 0,
    normalZ: 127,
    ...overrides
  };
}

describe("FaceRangeRecords", () => {
  it("keeps every chunk's records when it grows, and reuses a released slot", () => {
    const pool = new FaceRangeRecords(2);
    const first = pool.attribute;
    const record: number[] = [];
    function allocate(
      faces: number
    ): number {
      const ranges = FaceDirectionRanges.fromCounts([faces, 0, 0, 0, 0, 0, 0]);
      ranges.selectFacing(["both", "both", "both"], record);

      return pool.allocate(ranges);
    }
    function readDraw(
      slot: number
    ): number[] {
      const start = pool.byteOffset(slot, record[0]) / Uint32Array.BYTES_PER_ELEMENT;

      return Array.from(pool.attribute.array.subarray(start, start + 5));
    }
    const slots = [1, 2, 3, 4, 5].map(allocate);
    assert.notEqual(pool.attribute, first);
    pool.release(slots[1]);
    assert.equal(allocate(7), slots[1]);
    assert.deepEqual(slots.map(readDraw), [1, 7, 3, 4, 5].map((faces) => [6, faces, 0, 0, 0]));
  });
});

describe("FaceRegionTable", () => {
  it("gives each block slot one id, kept by a table seeded from it", () => {
    const table = new FaceRegionTable();
    const slots: [number, string][] = [[1, "top"], [1, "side"], [2, "top"]];
    const ids = slots.map((slot) => table.internRegion(...slot));
    assert.equal(new Set(ids).size, 3);
    assert.equal(table.count, 3);
    const seeded = new FaceRegionTable(table.assignments());
    for (const source of [table, seeded]) {
      assert.deepEqual(slots.toReversed().map((slot) => source.internRegion(...slot)), ids.toReversed());
    }
    assert.equal(seeded.internRegion(5, "top"), 3);
  });

  it("uploads unorm16 rects on change, keeping them when it grows by a row", () => {
    const table = new FaceRegionTable();
    const { texture, node } = table;
    const { version } = texture;
    const id = table.internRegion(0, "top");
    table.write(id, kRegion);
    table.write(id, { ...kRegion });
    assert.equal(texture.version, version + 1);
    for (let blockId = 1; blockId <= FACE_REGIONS_PER_ROW; blockId++) {
      table.internRegion(blockId, "top");
    }
    assert.notEqual(table.texture, texture);
    assert.equal(table.texture.image.height, 2);
    assert.equal(node.value, table.texture);
    assert.deepEqual(
      readTexels(table, id),
      Object.values(kRegion).map((value) => Math.fround(Math.round(value * 65535) / 65535))
    );
  });
});

describe("FaceTemplateTable", () => {
  it("shares a template between equal faces, whatever the rect behind their region", () => {
    const table = new FaceTemplateTable();
    const { version } = table.texture;
    const first = table.internFace(makeFace(0));
    const moved = makeFace(0, { region: new Uint16Array([100, 200, 4096, 4096]) });
    assert.equal(table.internFace(moved), first);
    assert.equal(table.texture.version, version + 1);
    assert.notEqual(table.internFace(makeFace(0.5)), first);
    assert.notEqual(table.internFace(makeFace(0, { regionId: 1 })), first);
    assert.equal(table.count, 3);
  });

  it("writes corners, tile coordinates, region id, normal axes and tile part", () => {
    const table = new FaceTemplateTable();
    const id = table.internFace(makeFace(2, {
      regionId: 7,
      uvs: new Uint16Array([26214, 0, 65535, 0, 65535, 13107, 26214, 13107])
    }));
    const texels = readTexels(table, id * FACE_TEMPLATE_TEXELS, FACE_TEMPLATE_TEXELS);
    const [left, top] = [0.4, 0.2].map(Math.fround);
    assert.deepEqual(texels.slice(0, 16), [2, 0, 0, left, 3, 0, 0, 1, 3, 1, 0, 1, 2, 1, 0, left]);
    const expected = {
      uv: [0, 0, top, top],
      region: [7, 0, 0, 0],
      normal: [0, 0, 1, 4],
      faceRect: [left, 0, 1, top]
    };
    for (const [name, texel] of Object.entries(expected)) {
      const offset = FACE_TEMPLATE_LAYOUT[name as keyof typeof expected] * 4;
      assert.deepEqual(texels.slice(offset, offset + 4), texel, name);
    }
  });

  it("repeats the last corner of a triangle", () => {
    const table = new FaceTemplateTable();
    const id = table.internFace(makeFace(0, { vertexCount: 3 }));
    const [third, fourth] = [2, 3].map((corner) => table.copyVertexTo(id, corner, new THREE.Vector3()));
    assert.deepEqual(third.toArray(), [1, 1, 0]);
    assert.deepEqual(fourth, third);
  });

  it("grows by whole rows, disposing the old texture and keeping templates", () => {
    const table = new FaceTemplateTable();
    const { texture, node } = table;
    let disposed = false;
    texture.addEventListener("dispose", () => {
      disposed = true;
    });
    for (let x = 0; x <= FACE_TEMPLATES_PER_ROW; x++) {
      table.internFace(makeFace(x));
    }
    assert.equal(table.texture.image.height, 2);
    assert.equal(node.value, table.texture);
    assert.equal(disposed, true);
    for (const id of [0, FACE_TEMPLATES_PER_ROW]) {
      assert.deepEqual(table.copyVertexTo(id, 1, new THREE.Vector3()).toArray(), [id + 1, 0, 0]);
    }
  });
});
