// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { AtlasAverages } from "../../../src/view/atlases/AtlasAverages.ts";
import { mockTexture } from "../../helpers/mockTexture.ts";

type Rgba = [r: number, g: number, b: number, a: number];
type Rect = Parameters<AtlasAverages["average"]>;

// CONSTANTS
const kTolerance = 1e-6;
const kRed: Rgba = [255, 0, 0, 255];
const kBlue: Rgba = [0, 0, 255, 255];
const kClear: Rgba = [0, 255, 0, 0];
const kGrey: Rgba = [128, 128, 128, 255];

function textureFromRows(
  rows: Rgba[][],
  flipY = true
): THREE.DataTexture {
  const imageRows = flipY ? rows : rows.toReversed();
  const data = new Uint8Array(imageRows.flat(2));
  const texture = new THREE.DataTexture(data, rows[0].length, rows.length);
  texture.flipY = flipY;

  return texture;
}

function makeTable(
  texture: THREE.Texture
): AtlasAverages {
  const table = AtlasAverages.fromTexture(texture);
  assert.ok(table);

  return table;
}

function assertAverage(
  table: AtlasAverages,
  rect: Rect,
  expected: number[]
): void {
  for (const [index, value] of table.average(...rect).entries()) {
    assert.ok(
      Math.abs(value - expected[index]) < kTolerance,
      `${rect}, channel ${index}: ${value} !== ${expected[index]}`
    );
  }
}

describe("AtlasAverages", () => {
  it("averages any texel rect, counting rows from the bottom", () => {
    for (const flipY of [true, false]) {
      const table = makeTable(textureFromRows([[kRed, kBlue], [kBlue, kBlue]], flipY));
      assertAverage(table, [0, 0, 1, 1], [0, 0, 1, 1]);
      assertAverage(table, [0, 1, 1, 2], [1, 0, 0, 1]);
      assertAverage(table, [0, 0, 2, 2], [0.25, 0, 0.75, 1]);
    }
  });

  it("weights colour by alpha and reports coverage", () => {
    assertAverage(makeTable(textureFromRows([[kRed, kClear]])), [0, 0, 2, 1], [1, 0, 0, 0.5]);
  });

  it("averages sRGB atlases in linear space", () => {
    const texture = textureFromRows([[kGrey]]);
    texture.colorSpace = THREE.SRGBColorSpace;
    const linear = (((128 / 255) + 0.055) / 1.055) ** 2.4;
    assertAverage(makeTable(texture), [0, 0, 1, 1], [linear, linear, linear, 1]);
  });

  it("allocates one extra row and column of float texels", () => {
    const { texture } = makeTable(textureFromRows([[kRed, kRed, kBlue], [kRed, kRed, kBlue]]));
    assert.deepEqual([texture.image.width, texture.image.height], [4, 3]);
    assert.equal(texture.type, THREE.FloatType);
    assert.equal(texture.minFilter, THREE.NearestFilter);
  });

  it("shares one table per readable texture, released with it", () => {
    assert.equal(AtlasAverages.fromTexture(mockTexture(16, 16)), null);
    const texture = textureFromRows([[kRed]]);
    const table = makeTable(texture);
    assert.equal(AtlasAverages.fromTexture(texture), table);
    assert.equal(AtlasAverages.peek(texture), table);
    let disposed = false;
    table.texture.addEventListener("dispose", () => {
      disposed = true;
    });
    texture.dispose();
    assert.equal(disposed, true);
    assert.equal(AtlasAverages.peek(texture), undefined);
    assert.notEqual(AtlasAverages.fromTexture(texture), table);
  });

  it("rebuilds only after its source changes, reallocating when resized", () => {
    const texture = textureFromRows([[kRed]]);
    const table = makeTable(texture);
    let disposed = 0;
    table.texture.addEventListener("dispose", () => disposed++);
    assert.equal(table.refresh(), false);
    texture.image.data?.set(kBlue);
    texture.needsUpdate = true;
    assert.equal(table.refresh(), true);
    assertAverage(table, [0, 0, 1, 1], [0, 0, 1, 1]);
    assert.equal(disposed, 0);
    texture.image = {
      data: new Uint8Array([...kRed, ...kRed]),
      width: 2,
      height: 1
    };
    texture.needsUpdate = true;
    table.refresh();
    assert.equal(disposed, 1);
    assert.equal(table.texture.image.width, 3);
    assertAverage(table, [0, 0, 2, 1], [1, 0, 0, 1]);
  });
});
