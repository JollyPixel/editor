// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import { VoxelLayerVisibility } from "../../src/view/VoxelLayerVisibility.ts";
import {
  chunkMeshes,
  countFaces,
  makeView,
  placeCube
} from "../helpers/view.ts";
import { makeLayer } from "../helpers/world.ts";

// CONSTANTS
const kMeshKey = /^voxel_chunk_((?:cell|layer:[^:]+):-?\d+,-?\d+,-?\d+)/;

function makeLayeredView(): VoxelView {
  const view = makeView({ layers: ["Top", "Ground"] });
  placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
  placeCube(view, "Top", { x: 1, y: 0, z: 0 });
  view.tick(0);

  return view;
}

function readCells(
  view: VoxelView
): Record<string, number> {
  view.tick(0);
  const ground = view.document.world.findLayer("Ground");

  return Object.fromEntries(chunkMeshes(view).map((mesh) => {
    const [, key] = kMeshKey.exec(mesh.name) ?? [];

    return [key.replace(ground?.id ?? "", "Ground"), countFaces(mesh)];
  }));
}

describe("VoxelView - composite layers", () => {
  it("draws the layers of one chunk cell in a single mesh, culling between them", () => {
    assert.deepEqual(readCells(makeLayeredView()), { "cell:0,0,0": 10 });
  });

  it("rebuilds the cells a layer change touches", () => {
    const cases: [
      name: string,
      change: (world: VoxelView["document"]["world"]) => void,
      cells: Record<string, number>
    ][] = [
      ["emptied", (world) => {
        world.removeVoxel("Top", { position: { x: 1, y: 0, z: 0 } });
      }, { "cell:0,0,0": 6 }],
      ["hidden", (world) => {
        world.updateLayer("Top", { visible: false });
      }, { "cell:0,0,0": 6 }],
      ["removed", (world) => {
        world.removeLayer("Top");
      }, { "cell:0,0,0": 6 }],
      ["moved to another cell", (world) => {
        world.placeLayer("Top", { x: 4, y: 0, z: 0 });
      }, { "cell:0,0,0": 6, "cell:1,0,0": 6 }],
      ["moved off the chunk grid", (world) => {
        world.placeLayer("Ground", { x: 2, y: 0, z: 0 });
      }, { "cell:0,0,0": 5, "layer:Ground:0,0,0": 5 }],
      ["both emptied", (world) => {
        world.removeVoxel("Top", { position: { x: 1, y: 0, z: 0 } });
        world.removeVoxel("Ground", { position: { x: 0, y: 0, z: 0 } });
      }, {}]
    ];
    for (const [name, change, cells] of cases) {
      const view = makeLayeredView();
      change(view.document.world);
      assert.deepEqual(readCells(view), cells, name);
    }
  });

  it("overrides the visibility of a layer in this view only", () => {
    const view = makeLayeredView();
    const { layerVisibility } = view;
    const { world } = view.document;
    layerVisibility.override("Top", false);
    assert.deepEqual(readCells(view), { "cell:0,0,0": 6 });
    assert.equal(world.findLayer("Top")?.visible, true);
    world.updateLayer("Top", { visible: false });
    layerVisibility.override("Top", true);
    assert.deepEqual(readCells(view), { "cell:0,0,0": 10 });
    layerVisibility.reset("Top");
    assert.deepEqual(readCells(view), { "cell:0,0,0": 6 });
  });
});

describe("VoxelLayerVisibility", () => {
  it("follows the layer until overridden, reporting each effective change", () => {
    let changes = 0;
    const visibility = new VoxelLayerVisibility(() => {
      changes++;
    });
    const layer = makeLayer({ name: "Ground" });
    assert.equal(visibility.isVisible(layer), true);
    visibility.override("Ground", false);
    visibility.override("Ground", false);
    assert.equal(visibility.isVisible(layer), false);
    assert.deepEqual([...visibility.overrides], [["Ground", false]]);
    assert.equal(changes, 1);
    visibility.reset("Top");
    assert.equal(changes, 1);
    visibility.reset("Ground");
    visibility.clear();
    assert.equal(changes, 2);
    visibility.override("Top", true);
    visibility.clear();
    assert.equal(changes, 4);
    assert.equal(visibility.overrides.size, 0);
  });
});
