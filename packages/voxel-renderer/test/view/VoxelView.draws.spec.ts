// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { PulledChunkGeometry } from "../../src/view/meshing/pulling/PulledChunkGeometry.ts";
import {
  chunkMeshes,
  makeView,
  placeCube
} from "../helpers/view.ts";

describe("VoxelView - single draw face limit", () => {
  it("switches existing meshes at the inclusive limit without rebuilding", () => {
    let frames = 0;
    const view = makeView({
      requestFrame: () => frames++
    });

    view.document.world.addLayer("Ground");
    placeCube(view, "Ground", { x: -1, y: 0, z: 0 });
    view.flush();

    const version = view.meshVersion;
    const [{ geometry }] = chunkMeshes(view);
    assert.ok(geometry instanceof PulledChunkGeometry);

    const camera = new THREE.PerspectiveCamera();
    camera.position.set(5, 5, 5);
    camera.updateMatrixWorld();

    const matrix = new THREE.Matrix4();
    const records: number[] = [];

    assert.equal(view.rendering.singleDrawMaxFaces, 0);
    geometry.selectFacing(camera, matrix, THREE.FrontSide, records);
    assert.equal(records.length, 3);

    frames = 0;
    view.rendering.singleDrawMaxFaces = geometry.faceCount;
    view.rendering.singleDrawMaxFaces = geometry.faceCount + 0.5;
    assert.equal(frames, 1);

    geometry.selectFacing(camera, matrix, THREE.FrontSide, records);
    assert.equal(records.length, 1);
    assert.equal(geometry.ranges.faces(records[0]), geometry.faceCount);

    geometry.selectFacing(camera, matrix, THREE.BackSide, records);
    assert.equal(records.length, 1);

    geometry.selectFacing(camera, matrix, THREE.FrontSide, records, true);
    assert.equal(records.length, 3);

    view.rendering.singleDrawMaxFaces = geometry.faceCount - 1;
    geometry.selectFacing(camera, matrix, THREE.FrontSide, records);
    assert.equal(records.length, 3);

    view.flush();
    assert.equal(view.meshVersion, version);
    assert.equal(chunkMeshes(view)[0].geometry, geometry);
  });

  it("normalizes each view's limit independently", () => {
    const view = makeView({
      rendering: { singleDrawMaxFaces: 64.5 }
    });

    assert.equal(view.rendering.singleDrawMaxFaces, 64);
    assert.equal(makeView().rendering.singleDrawMaxFaces, 0);

    for (const limit of [-1, Infinity, NaN]) {
      view.rendering.singleDrawMaxFaces = limit;
      assert.equal(view.rendering.singleDrawMaxFaces, 0);
    }
  });
});
