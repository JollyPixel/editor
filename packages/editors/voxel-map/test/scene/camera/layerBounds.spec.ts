// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { nearestLayerBounds } from "../../../src/scene/camera/layerBounds.ts";
import { createWorld } from "../../helpers/voxels.ts";

describe("nearestLayerBounds", () => {
  test("picks the layer nearest to the world origin, among the visible ones with voxels", () => {
    const world = createWorld({
      Empty: {},
      Hidden: { "1,0,0": 1 },
      Far: { "100,0,100": 1 },
      Near: { "20,0,0": 1 }
    });
    world.updateLayer("Hidden", { visible: false });

    assert.deepEqual(nearestLayerBounds(world.layers())?.min.toArray(), [20, 0, 0]);

    world.removeLayer("Far");
    world.removeLayer("Near");
    assert.equal(nearestLayerBounds(world.layers()), null);
  });
});
