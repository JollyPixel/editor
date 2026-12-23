// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { TerrainView } from "#src/view/TerrainView.ts";

describe("TerrainView wireframe", () => {
  test("starts hidden and toggles on the surface's own material, redrawing each time", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0));
    let frames = 0;
    const view = new TerrainView(terrain, { requestFrame: () => frames++ });
    const { material } = view;
    const meshes = view.root.children.length;
    frames = 0;

    const initial = view.wireframe;
    const shown = [true, false].map((next) => {
      view.wireframe = next;

      return view.wireframe;
    });

    assert.equal(initial, false);
    assert.deepEqual(shown, [true, false]);
    assert.equal(frames, 2);
    assert.equal(view.material, material);
    assert.equal(view.root.children.length, meshes);
  });
});
