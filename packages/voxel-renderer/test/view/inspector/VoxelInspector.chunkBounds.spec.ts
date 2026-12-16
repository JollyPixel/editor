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
import { CHUNK_SIZE as kChunkSize } from "../../helpers/ids.ts";
import {
  findGroup,
  makeInspectorView
} from "./VoxelInspector.helpers.ts";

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

function makeBoundsView(
  chunks = 1
): VoxelView {
  const view = makeInspectorView({ inspector: { chunkBounds: true } });
  fillChunks(view, "Ground", chunks);
  view.tick(0);

  return view;
}

describe("VoxelInspector - chunk bounds", () => {
  it("is off by default and toggles its boxes independently of the mode", () => {
    const view = makeInspectorView();
    assert.equal(view.inspector.chunkBounds, false);
    assert.equal(findGroup(view, kBoundsName), undefined);

    view.inspector.chunkBounds = true;
    assert.equal(view.inspector.mode, "off");
    assert.deepEqual(outlinedChunkCoords(view), ["0,0,0"]);
    assert.equal(findGroup(view), undefined);

    view.inspector.chunkBounds = false;
    assert.equal(view.inspector.chunkBounds, false);
    assert.equal(findGroup(view, kBoundsName), undefined);

    view.inspector.chunkBounds = true;
    assert.deepEqual(outlinedChunkCoords(view), ["0,0,0"]);
  });

  it("keeps all outlines in one draw as the buffer grows", () => {
    const view = makeBoundsView(17);

    assert.deepEqual(
      outlinedChunkCoords(view),
      Array.from({ length: 17 }, (_, index) => `${index},0,0`).sort()
    );
    assert.equal(
      view.root.children.filter((child) => child.name === kBoundsName).length,
      1
    );
  });

  it("matches the shared edges of levels above and below zero", () => {
    const view = makeView({ inspector: { chunkBounds: true } });
    view.document.world.addLayer("Stack");
    placeCube(view, "Stack", { x: 0, y: -1, z: 0 });
    placeCube(view, "Stack", { x: 0, y: 0, z: 0 });
    view.tick(0);

    const { geometry } = boundsLines(view.root);
    const positions = geometry.getAttribute("position");
    const colors = geometry.getAttribute("color");
    const lower = positions.getY(0) < 0 ? 0 : 8;
    const upper = 8 - lower;
    function color(
      index: number
    ): THREE.Color {
      return new THREE.Color().fromBufferAttribute(colors, index);
    }

    assert.deepEqual(color(lower + 4), color(upper));
    assert.notDeepEqual(color(lower), color(upper));
    assert.notDeepEqual(color(upper), color(upper + 4));
  });

  it("shifts the box by the layer position", () => {
    const view = makeView({ inspector: { chunkBounds: true } });
    view.document.world.addLayer("Shifted").position = { x: 10, y: 20, z: 30 };
    placeCube(view, "Shifted", { x: 10, y: 20, z: 30 });
    view.tick(0);

    assert.deepEqual(readCorner(boundsLines(view.root), 0), [10, 20, 30]);
  });

  it("copies bounds passed to registerChunk", () => {
    const parent = new THREE.Group();
    const inspector = new VoxelInspector(
      {
        parent,
        solids: new THREE.Group(),
        world: new VoxelWorld(kChunkSize),
        blockRegistry: new BlockRegistry()
      },
      {
        chunkBounds: true,
        chunkBoundsColor: 0xFF0000
      }
    );
    const origin = { x: 1, y: 2, z: 3 };

    inspector.registerChunk("chunk", [], new MeshBuildStats(), { origin, size: 4 });
    origin.x = 99;
    inspector.chunkBounds = false;
    inspector.chunkBounds = true;

    const lines = boundsLines(parent);
    assert.deepEqual(readCorner(lines, 0), [1, 2, 3]);
    assert.deepEqual(readCorner(lines, 7), [5, 6, 7]);
    const colors = lines.geometry.getAttribute("color");
    for (let index = 0; index < 8; index++) {
      assert.deepEqual(new THREE.Color().fromBufferAttribute(colors, index), new THREE.Color(0xFF0000));
    }
  });

  it("outlines a chunk that produced no geometry", () => {
    const view = createView({
      chunkSize: kChunkSize,
      layers: ["Ground"],
      inspector: { chunkBounds: true }
    });
    fillChunks(view, "Ground", 1);
    view.tick(0);

    assert.equal(view.inspector.mesh.stats.chunks, 1);
    assert.equal(view.inspector.mesh.stats.meshes, 0);
    assert.deepEqual(outlinedChunkCoords(view), ["0,0,0"]);
  });

  it("keeps the other outlines when a chunk in the middle goes away", () => {
    const view = makeBoundsView(3);

    view.inspector.unregisterChunk("cell:1,0,0");
    assert.deepEqual(outlinedChunkCoords(view), ["0,0,0", "2,0,0"]);

    view.inspector.unregisterChunk("cell:0,0,0");
    assert.deepEqual(outlinedChunkCoords(view), ["2,0,0"]);
  });

  it("hides the lines once the last outlined chunk is removed", () => {
    const view = makeBoundsView();
    const lines = boundsLines(view.root);
    assert.equal(lines.visible, true);

    view.document.world.removeLayer("Ground");
    view.tick(0);

    assert.deepEqual(outlinedChunkCoords(view), []);
    assert.equal(lines.visible, false);
  });

  it("stays out of raycasts", () => {
    const lines = boundsLines(makeBoundsView().root);
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(1, 0, -10),
      new THREE.Vector3(0, 0, 1)
    );

    assert.deepEqual(raycaster.intersectObject(lines), []);
  });

  it("detaches the bounds lines on dispose", () => {
    const view = makeBoundsView();

    view.dispose();

    assert.equal(findGroup(view, kBoundsName), undefined);
  });
});
