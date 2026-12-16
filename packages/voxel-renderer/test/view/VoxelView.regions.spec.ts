// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  chunkMeshes,
  countFaces,
  makeView,
  placeCube
} from "../helpers/view.ts";
import { regionOrigin } from "../../src/view/chunks/RenderRegions.ts";
import { ViewDistance } from "../../src/view/options/index.ts";
import type { VoxelView } from "../../src/view/VoxelView.ts";

function visible(
  view: VoxelView
) {
  return chunkMeshes(view).filter((mesh) => mesh.visible);
}

function ground() {
  const view = makeView();
  view.document.world.addLayer("Ground");
  for (const y of [-1, 0]) {
    placeCube(view, "Ground", { x: 0, y, z: 0 });
  }
  view.flush();

  return view;
}

describe("VoxelView - render regions", () => {
  it("keeps grid boundaries stable for negative coordinates", () => {
    for (const size of [4, 16, 32]) {
      const starts = [-2, -1, 0, 1].map(
        (x) => regionOrigin({ x: x * size, y: 0, z: 0 }, size, "x").x
      );

      assert.deepEqual(starts, [-3 * size, -size, -size, size]);
    }
  });

  it("combines adjacent floors only with a centered vertical axis", () => {
    const view = ground();
    const original = visible(view);

    assert.equal(original.length, 2);
    view.rendering.regions = "world";
    view.flush();
    assert.deepEqual(visible(view), original);

    view.rendering.regions = "y";
    view.flush();
    assert.equal(visible(view).length, 1);
    const [region] = visible(view);
    assert.equal(countFaces(region), 10);
    assert.deepEqual(region.position.toArray(), [0, -4, 0]);
    assert.deepEqual(region.geometry.boundingBox?.min.toArray(), [0, 3, 0]);
    assert.deepEqual(region.geometry.boundingBox?.max.toArray(), [1, 5, 1]);

    view.lighting.castShadow = true;
    assert.equal(region.castShadow, true);
    view.rendering.regions = "off";
    assert.deepEqual(visible(view), original);
    assert.equal(region.parent, null);
    view.dispose();
  });

  it("restores individual sources during partial culling and reuses the region", () => {
    const view = ground();
    view.rendering.regions = "y";
    view.flush();
    const [region] = visible(view);

    view.focus = { x: 2, y: 5, z: 2 };
    view.range.viewDistance = new ViewDistance({
      chunks: 1,
      shape: "sphere",
      hysteresis: 0
    });
    view.tick(0);
    assert.equal(region.visible, false);
    assert.equal(visible(view).length, 1);

    view.range.viewDistance = ViewDistance.Unlimited;
    view.tick(0);
    assert.deepEqual(visible(view), [region]);

    view.document.world.removeVoxel("Ground", { position: { x: 0, y: -1, z: 0 } });
    view.flush();
    assert.equal(region.parent, null);
    assert.equal(visible(view).length, 1);
    assert.equal(countFaces(visible(view)[0]), 6);
    view.dispose();
  });

  it("builds regions once the chunk queue is empty, even on a spent budget", () => {
    const view = makeView({ meshing: { budgetMs: Number.MIN_VALUE } });
    view.document.world.addLayer("Ground");
    for (const y of [-1, 0]) {
      placeCube(view, "Ground", { x: 0, y, z: 0 });
    }
    view.rendering.regions = "y";

    view.tick(0);
    assert.equal(visible(view).length, 1);
    view.tick(0);
    assert.equal(view.pendingRebuilds, 0);
    assert.equal(visible(view).length, 1);
    assert.equal(countFaces(visible(view)[0]), 10);
    view.dispose();
  });

  it("keeps chunks on their own under a material customizer", () => {
    const view = makeView({
      rendering: {
        customizer: () => undefined,
        regions: "y"
      }
    });
    view.document.world.addLayer("Ground");
    for (const y of [-1, 0]) {
      placeCube(view, "Ground", { x: 0, y, z: 0 });
    }
    view.flush();

    assert.equal(visible(view).length, 2);
    view.dispose();
  });

  it("replaces edited regions and leaves distant regions intact", () => {
    const view = ground();
    view.rendering.regions = "y";
    for (const y of [-1, 0]) {
      placeCube(view, "Ground", { x: 8, y, z: 0 });
    }
    view.flush();

    const previous = visible(view);
    assert.equal(previous.length, 2);
    placeCube(view, "Ground", { x: 1, y: 0, z: 0 });
    view.flush();

    assert.equal(visible(view).length, 2);
    for (const mesh of previous) {
      assert.equal(visible(view).includes(mesh), mesh.position.x === 8);
    }
    assert.equal(view.pendingRebuilds, 0);
    view.dispose();
  });
});
