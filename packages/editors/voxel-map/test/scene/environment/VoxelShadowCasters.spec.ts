// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  VoxelView
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VoxelShadowCasters } from "../../../src/scene/environment/VoxelShadowCasters.ts";
import { fillLayer } from "../../helpers/voxels.ts";

describe("VoxelShadowCasters", () => {
  test("bounds the layers shown or hidden locally, over their authored visibility", (t) => {
    const document = new VoxelDocument();
    fillLayer(document.world, "Near", { "0,0,0": 1 });
    fillLayer(document.world, "Far", { "300,0,0": 1 });
    const view = new VoxelView(document);
    t.after(() => view.dispose());
    const casters = new VoxelShadowCasters(view);
    function span(): number[] | null {
      const bounds = casters.bounds();

      return bounds && [bounds.min.x, bounds.max.x];
    }
    assert.deepEqual(span(), [0, 301]);

    view.layerVisibility.override("Far", false);
    assert.deepEqual(span(), [0, 1]);

    document.world.updateLayer("Far", { visible: false });
    view.layerVisibility.override("Far", true);
    view.layerVisibility.override("Near", false);
    assert.deepEqual(span(), [300, 301]);

    view.layerVisibility.override("Far", false);
    assert.equal(span(), null);
  });
});
