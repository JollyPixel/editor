// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { MergePlan } from "../../../src/features/layers/MergePlan.ts";
import { createLayeredWorld } from "../../helpers/mapLayers.ts";
import { createWorld } from "../../helpers/voxels.ts";

describe("MergePlan", () => {
  test("offers every map layer but the source, top first", () => {
    const world = createLayeredWorld();
    world.addLayer("House draft", { id: "template-draft:house" });

    assert.deepEqual(MergePlan.planMerge(world, "B").targets, ["C", "A"]);
    assert.deepEqual(MergePlan.planMerge(createWorld({ Only: {} }), "Only").targets, []);
  });

  test("plans nothing for an unknown source", () => {
    const { targets, warnings } = MergePlan.planMerge(createLayeredWorld(), "NoSuch");

    assert.deepEqual([targets, warnings], [[], []]);
  });

  test("warns about folded properties and a hidden layer becoming visible", () => {
    const hidden = { visible: false };
    const custom = { properties: { biome: "forest" } };

    for (const [patch, expected] of [
      [{}, []],
      [custom, [/custom propertie/]],
      [hidden, [/hidden/]],
      [{ ...hidden, ...custom }, [/./, /./]]
    ] as const) {
      const world = createLayeredWorld();
      world.updateLayer("B", patch);
      const { warnings } = MergePlan.planMerge(world, "B");

      assert.equal(warnings.length, expected.length, JSON.stringify(patch));
      for (const [index, pattern] of expected.entries()) {
        assert.match(warnings[index], pattern);
      }
    }
  });
});
