// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SPLAT_CHANNELS,
  SplatTexels
} from "#src/terrain/chunk/SplatTexels.ts";

function texel(
  indices: number[],
  weights: number[]
): SplatTexels {
  return new SplatTexels(Uint8Array.from(indices), Uint8Array.from(weights));
}

function slotWeights(
  { indices, weights }: SplatTexels
): Record<number, number> {
  const result: Record<number, number> = {};
  for (let channel = 0; channel < SPLAT_CHANNELS; channel++) {
    if (weights[channel] > 0) {
      result[indices[channel]] = (result[indices[channel]] ?? 0) + weights[channel];
    }
  }

  return result;
}

describe("SplatTexels", () => {
  test("texels whose weights do not sum to 255 are refused, built or decoded", () => {
    const bytes = SplatTexels.uniform(2, 3).encode();
    bytes[bytes.length - 1] = 1;

    assert.throws(() => texel([0, 0, 0, 0], [254, 0, 0, 0]), RangeError);
    assert.throws(() => texel([0, 0, 0], [255, 0, 0]), RangeError);
    assert.throws(() => texel([0, 0, 0, 0], []), RangeError);
    assert.equal(SplatTexels.decode(bytes, 2), null);
    assert.equal(SplatTexels.decode(SplatTexels.uniform(1).encode(), 2), null);
  });

  test("encoded texels decode the same", () => {
    const texels = SplatTexels.uniform(2, 3);

    assert.deepEqual(SplatTexels.decode(texels.encode(), 2), texels);
  });

  test("blending moves the texel toward the material and keeps 255 in total", () => {
    const splat = texel([0, 0, 0, 0], [255, 0, 0, 0]);

    splat.blend(0, 4, 0.25);

    assert.deepEqual(slotWeights(splat), { 0: 191, 4: 64 });
  });

  test("a material not among the four replaces the weakest, whose weight goes to the others", () => {
    const splat = texel([1, 2, 3, 5], [100, 80, 60, 15]);

    splat.blend(0, 9, 0.2);

    const weights = slotWeights(splat);
    assert.equal(weights[5], undefined);
    assert.equal(weights[9], 51);
    assert.equal(Object.values(weights).reduce((sum, weight) => sum + weight, 0), 255);
  });

  test("full strength leaves only the painted material", () => {
    const splat = texel([1, 2, 3, 4], [64, 64, 64, 63]);

    splat.blend(0, 2, 1);

    assert.deepEqual(slotWeights(splat), { 2: 255 });
  });
});
