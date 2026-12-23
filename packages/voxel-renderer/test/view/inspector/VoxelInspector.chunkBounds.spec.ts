// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../../src/view/VoxelView.ts";
import { VoxelInspector } from "../../../src/view/inspector/index.ts";
import { MeshBuildStats } from "../../../src/view/meshing/index.ts";
import { BlockRegistry } from "../../../src/document/blocks/index.ts";
import { VoxelWorld } from "../../../src/document/world/index.ts";
import {
  createView,
  makeView,
  fillChunks,
  outlinedChunkCoords,
  placeCube
} from "../../helpers/view.ts";

// CONSTANTS
const kBoundsName = "VoxelInspector:chunkBounds";

function boundsLines(
  root: THREE.Object3D
): THREE.LineSegments {
  const lines = root.getObjectByName(kBoundsName);
  assert.ok(lines instanceof THREE.LineSegments);

  return lines;
}

function readCorner(
  lines: THREE.LineSegments,
  corner: number
): number[] {
  return new THREE.Vector3()
    .fromBufferAttribute(lines.geometry.getAttribute("position"), corner)
    .toArray();
}

function readColor(
  lines: THREE.LineSegments,
  corner: number
): THREE.Color {
  return new THREE.Color().fromBufferAttribute(lines.geometry.getAttribute("color"), corner);
}

function makeBoundsView(
  chunks: number
): VoxelView {
  const view = makeView({ inspector: { chunkBounds: true } });
  fillChunks(view, "Ground", chunks);
  view.tick(0);

  return view;
}

describe("VoxelInspector - chunk bounds", () => {
  it("is off by default and toggles independently of the mode", () => {
    const view = makeView();
    fillChunks(view, "Ground", 1);
    view.tick(0);
    assert.equal(view.inspector.chunkBounds, false);
    assert.equal(view.root.getObjectByName(kBoundsName), undefined);
    for (const enabled of [true, false, true]) {
      view.inspector.chunkBounds = enabled;
      assert.equal(view.inspector.chunkBounds, enabled);
      assert.equal(view.inspector.mode, "off");
      assert.deepEqual(outlinedChunkCoords(view), enabled ? ["0,0,0"] : []);
      assert.equal(view.root.getObjectByName(kBoundsName) !== undefined, enabled);
    }
    view.dispose();
    assert.equal(view.root.getObjectByName(kBoundsName), undefined);
  });

  it("keeps all outlines in one draw as chunks come and go", () => {
    const view = makeBoundsView(17);
    const lines = boundsLines(view.root);
    const expected = Array.from({ length: 17 }, (_, index) => `${index},0,0`);
    assert.deepEqual(outlinedChunkCoords(view), expected.toSorted());
    assert.equal(view.root.children.filter(({ name }) => name === kBoundsName).length, 1);
    for (const coords of ["1,0,0", "0,0,0", "16,0,0"]) {
      view.inspector.unregisterChunk(`cell:${coords}`);
      expected.splice(expected.indexOf(coords), 1);
      assert.deepEqual(outlinedChunkCoords(view), expected.toSorted());
    }
    assert.equal(lines.visible, true);
    view.document.world.removeLayer("Ground");
    view.tick(0);
    assert.deepEqual(outlinedChunkCoords(view), []);
    assert.equal(boundsLines(view.root).visible, false);
  });

  it("matches the shared edges of levels above and below zero", () => {
    const view = makeView({ inspector: { chunkBounds: true } });
    placeCube(view, "Ground", { x: 0, y: -1, z: 0 });
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    view.tick(0);
    const lines = boundsLines(view.root);
    const lower = readCorner(lines, 0)[1] < 0 ? 0 : 8;
    const upper = 8 - lower;
    assert.deepEqual(readColor(lines, lower + 4), readColor(lines, upper));
    assert.notDeepEqual(readColor(lines, lower), readColor(lines, upper));
    assert.notDeepEqual(readColor(lines, upper), readColor(lines, upper + 4));
  });

  it("shifts the box by the layer position", () => {
    const view = makeView({ inspector: { chunkBounds: true } });
    const position = { x: 10, y: 20, z: 30 };
    view.document.world.placeLayer("Ground", position);
    placeCube(view, "Ground", position);
    view.tick(0);
    assert.deepEqual(readCorner(boundsLines(view.root), 0), [10, 20, 30]);
  });

  it("copies the bounds it is handed and draws them in one given colour", () => {
    const parent = new THREE.Group();
    const inspector = new VoxelInspector(
      {
        parent,
        solids: new THREE.Group(),
        world: new VoxelWorld(4),
        blockRegistry: new BlockRegistry()
      },
      { chunkBounds: true, chunkBoundsColor: 0xFF0000 }
    );
    const origin = { x: 1, y: 2, z: 3 };
    inspector.registerChunk("chunk", [], new MeshBuildStats(), { origin, size: 4 });
    origin.x = 99;
    inspector.chunkBounds = false;
    inspector.chunkBounds = true;
    const lines = boundsLines(parent);
    assert.deepEqual(readCorner(lines, 0), [1, 2, 3]);
    assert.deepEqual(readCorner(lines, 7), [5, 6, 7]);
    for (let corner = 0; corner < 8; corner++) {
      assert.deepEqual(readColor(lines, corner), new THREE.Color(0xFF0000));
    }
  });

  it("outlines a chunk that produced no geometry", () => {
    const view = createView({
      chunkSize: 4,
      layers: ["Ground"],
      inspector: { chunkBounds: true }
    });
    fillChunks(view, "Ground", 1);
    view.tick(0);
    const { chunks, meshes } = view.inspector.mesh.stats;
    assert.deepEqual([chunks, meshes], [1, 0]);
    assert.deepEqual(outlinedChunkCoords(view), ["0,0,0"]);
  });

  it("stays out of raycasts", () => {
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(1, 0, -10),
      new THREE.Vector3(0, 0, 1)
    );
    assert.deepEqual(raycaster.intersectObject(boundsLines(makeBoundsView(1).root)), []);
  });
});
