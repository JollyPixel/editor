// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  VoxelView
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VoxelShadowCasters } from "../../../src/scene/environment/VoxelShadowCasters.ts";

function setup() {
  const document = new VoxelDocument({
    layers: ["Near", "Far"]
  });
  for (const [layerName, x] of [["Near", 0], ["Far", 300]] as const) {
    document.world.placeVoxel(layerName, {
      position: { x, y: 0, z: 0 },
      blockId: 1
    });
  }
  const view = new VoxelView(document);
  const casters = new VoxelShadowCasters(view);

  function span(): [number, number] | null {
    const bounds = casters.bounds();

    return bounds === null ? null : [bounds.min.x, bounds.max.x];
  }

  return { document, view, span };
}

describe("VoxelShadowCasters", () => {
  test("bounds the layers shown or hidden locally, over their authored visibility", (t) => {
    const { document, view, span } = setup();
    t.after(() => view.dispose());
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
