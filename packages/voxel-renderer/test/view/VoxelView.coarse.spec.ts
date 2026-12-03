// Import Node.js Dependencies
import {
  afterEach,
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import {
  chunkMeshes,
  makeView,
  placeCube,
  type ViewTestOptions
} from "../helpers/view.ts";
import {
  inProcessWorkers,
  meshInWorkers,
  meshSnapshot
} from "../helpers/meshWorkers.ts";
import { CHUNK_SIZE as kChunkSize } from "../helpers/ids.ts";

// CONSTANTS
const kLayer = "Ground";
const kLength = 16 * kChunkSize;
const kCoarseStart = 4 * kChunkSize;
const kFocus = { x: 2, y: 0, z: 2 };
const kViews = new Set<VoxelView>();

function makeStrip(
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView({
    layers: [kLayer],
    range: { coarseDistances: [4] },
    ...options
  });
  for (let x = 0; x < kLength; x++) {
    for (let z = 0; z < kChunkSize; z++) {
      for (let y = 0; y < 2; y++) {
        placeCube(view, kLayer, { x, y, z });
      }
    }
  }
  view.focus = kFocus;
  kViews.add(view);

  return view;
}

function carveChunk(
  view: VoxelView
): void {
  for (let x = 40; x < 44; x++) {
    for (let z = 0; z < kChunkSize; z++) {
      for (let y = 0; y < 2; y++) {
        view.document.world.removeVoxel(kLayer, { position: { x, y, z } });
      }
    }
  }
}

function isCoarse(
  mesh: THREE.Mesh
): boolean {
  return mesh.scale.x !== 1;
}

function drawn(
  view: VoxelView
): THREE.Mesh[] {
  return chunkMeshes(view).filter((mesh) => mesh.visible);
}

describe("VoxelView - coarse meshes", () => {
  afterEach(() => {
    for (const view of kViews) {
      view.dispose();
    }
    kViews.clear();
  });

  it("draws distant chunks through half-resolution meshes", () => {
    const view = makeStrip();
    view.flush();

    const meshes = drawn(view);
    const coarse = meshes.filter(isCoarse);
    assert.ok(coarse.length > 0);
    assert.ok(coarse.every((mesh) => mesh.scale.x === 2 && mesh.position.x >= kCoarseStart));
    assert.ok(meshes.filter((mesh) => !isCoarse(mesh)).every((mesh) => mesh.position.x < kCoarseStart));
  });

  it("draws every chunk in full again once the distances are cleared", () => {
    const view = makeStrip();
    view.flush();

    view.range.coarseDistances = [];
    view.tick(0);

    assert.equal(chunkMeshes(view).filter(isCoarse).length, 0);
    assert.equal(drawn(view).length, kLength / kChunkSize);
  });

  it("rejects distances that are not positive and increasing when assigned", () => {
    const view = makeStrip();

    for (const distances of [[8, 8], [16, 8], [0], [Infinity]]) {
      assert.throws(() => {
        view.range.coarseDistances = distances;
      }, RangeError);
    }
    assert.deepEqual(view.range.coarseDistances, [4]);
  });

  it("casts and receives shadows on coarse meshes as the lighting asks", () => {
    const view = makeStrip();
    view.lighting.castShadow = true;
    view.flush();
    view.lighting.receiveShadow = true;

    const coarse = chunkMeshes(view).filter(isCoarse);
    assert.ok(coarse.length > 0);
    assert.ok(coarse.every((mesh) => mesh.castShadow && mesh.receiveShadow));
  });

  it("ignores the distances while the focus is null", () => {
    const view = makeStrip();
    view.focus = null;
    view.flush();

    assert.equal(chunkMeshes(view).filter(isCoarse).length, 0);
  });

  it("advances meshVersion when coarse meshes take over from chunks", () => {
    const view = makeStrip();
    view.flush();
    const version = view.meshVersion;

    view.focus = { x: kLength - 2, y: 0, z: 2 };
    view.flush();

    assert.ok(view.meshVersion > version);
  });

  it("rebuilds the coarse mesh over an edited chunk", () => {
    const view = makeStrip();
    view.flush();
    carveChunk(view);
    view.flush();

    const expected = makeStrip();
    carveChunk(expected);
    expected.flush();
    assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
  });

  it("builds the same coarse meshes in workers as on the main thread", async() => {
    const workers = inProcessWorkers();
    const view = makeStrip({
      meshing: { workers: { createWorker: workers.createWorker, count: 2 } }
    });
    view.init();
    await meshInWorkers(view);

    const expected = makeStrip();
    expected.init();
    expected.flush();
    const snapshot = meshSnapshot(view);
    assert.ok([...snapshot.keys()].some((key) => key.includes("coarse")));
    assert.deepEqual(snapshot, meshSnapshot(expected));
  });
});
