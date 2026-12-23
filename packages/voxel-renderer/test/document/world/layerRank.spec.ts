// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  compareLayerRanks,
  isLayerRank,
  rankBetween
} from "../../../src/document/world/layerRank.ts";

function assertBetween(
  lower: string | null,
  upper: string | null
): string {
  const rank = rankBetween(lower, upper);
  assert.ok(isLayerRank(rank), rank);
  assert.ok(lower === null || rank > lower, `${rank} > ${lower}`);
  assert.ok(upper === null || rank < upper, `${rank} < ${upper}`);

  return rank;
}

describe("layer ranks", () => {
  it("find room between any two bounds, however often", () => {
    for (const [lower, upper] of [
      [null, null],
      [null, "V"],
      ["V", null],
      ["1", "2"],
      ["a", "a1"],
      ["zz", null],
      [null, "01"]
    ]) {
      assertBetween(lower, upper);
    }
    let lower: string | null = null;
    let upper = "V";
    for (let step = 0; step < 100; step++) {
      lower = assertBetween(lower, upper);
      upper = assertBetween(lower, upper);
    }
    assert.ok(rankBetween("V", "V") > "V", "above the lower of two tied bounds");
  });

  it("order by rank, then by id", () => {
    const [first, second, third] = [
      { id: "b", rank: "1" },
      { id: "a", rank: "V" },
      { id: "b", rank: "V" }
    ];
    assert.deepEqual([third, second, first].sort(compareLayerRanks), [first, second, third]);
    assert.equal(compareLayerRanks(first, { ...first }), 0);
  });

  it("are base-62 digits not ending with 0", () => {
    assert.deepEqual(["V", "0V", "V0", "", "a-b", 3].filter(isLayerRank), ["V", "0V"]);
  });
});
