// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { VoxelWorld } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { MapLayers } from "../../../src/features/layers/MapLayers.ts";
import { EditContext, SelectionStore } from "../../../src/state/index.ts";
import { createEditorMap } from "../../helpers/editorMap.ts";
import { mapAccess } from "../../helpers/mapAccess.ts";

function makeWorld(): VoxelWorld {
  const world = new VoxelWorld(4);
  world.addLayer("A");
  world.addLayer("B");
  world.addLayer("C");

  return world;
}

describe("MapLayers selection", () => {
  test("selects an entry on creation and moves off a removed layer", () => {
    const world = makeWorld();
    const selection = new SelectionStore();
    new MapLayers({
      world,
      editContext: new EditContext(),
      selection,
      editorMap: createEditorMap(world),
      access: mapAccess()
    });

    assert.notEqual(selection.current, null);

    selection.selectVoxelLayer("B");
    world.removeLayer("B");

    assert.notEqual(selection.current, null);
    assert.notEqual(selection.voxelLayer, "B");
  });

  test("stops reconciling once disposed", () => {
    const world = makeWorld();
    const selection = new SelectionStore();
    const layers = new MapLayers({
      world,
      editContext: new EditContext(),
      selection,
      editorMap: createEditorMap(world),
      access: mapAccess()
    });
    selection.selectVoxelLayer("C");

    layers.dispose();
    world.removeLayer("C");

    assert.equal(selection.voxelLayer, "C");
  });
});
