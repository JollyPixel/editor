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
  disposeViews,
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

function* stripCells(
  start: number,
  end: number
): IterableIterator<THREE.Vector3Like> {
  for (let x = start; x < end; x++) {
    for (let z = 0; z < kChunkSize; z++) {
      yield { x, y: 0, z };
      yield { x, y: 1, z };
    }
  }
}

function makeStrip(
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView({
    range: { coarseDistances: [4] },
    ...options
  });
  for (const cell of stripCells(0, kLength)) {
    placeCube(view, kLayer, cell);
  }
  view.focus = { x: 2, y: 0, z: 2 };

  return view;
}

function carveChunk(
  view: VoxelView
): void {
  for (const position of stripCells(40, 44)) {
    view.document.world.removeVoxel(kLayer, { position });
  }
}

function coarseMeshes(
  view: VoxelView
): THREE.Mesh[] {
  return chunkMeshes(view).filter(({ scale }) => scale.x !== 1);
}

function countDrawn(
  view: VoxelView
): number {
  return chunkMeshes(view).filter(({ visible }) => visible).length;
}

describe("VoxelView - coarse meshes", () => {
  afterEach(disposeViews);

  it("draws distant chunks at half resolution until the distances are cleared", () => {
    const view = makeStrip();
    view.lighting.castShadow = true;
    view.flush();
    view.lighting.receiveShadow = true;
    const coarse = coarseMeshes(view);
    assert.equal(coarse.length, (kLength - kCoarseStart) / (2 * kChunkSize));
    for (const { scale, position, castShadow, receiveShadow } of coarse) {
      assert.equal(scale.x, 2);
      assert.ok(position.x >= kCoarseStart);
      assert.ok(castShadow && receiveShadow);
    }
    for (const mesh of chunkMeshes(view)) {
      if (!coarse.includes(mesh)) {
        assert.equal(mesh.visible, mesh.position.x < kCoarseStart, `x=${mesh.position.x}`);
      }
    }
    const { meshVersion } = view;
    view.focus = { x: kLength - 2, y: 0, z: 2 };
    view.flush();
    assert.ok(view.meshVersion > meshVersion);
    view.range.coarseDistances = [];
    view.tick(0);
    assert.equal(coarseMeshes(view).length, 0);
    assert.equal(countDrawn(view), kLength / kChunkSize);
  });

  it("swaps the materials of coarse meshes beyond farDistance", () => {
    const view = makeStrip({
      range: { coarseDistances: [4], farDistance: 8 }
    });
    view.flush();
    const [near, far] = [16, 56].map((x) => {
      const mesh = coarseMeshes(view).find(({ position }) => position.x === x);
      assert.ok(mesh);

      return mesh;
    });
    const { material } = near;
    assert.notEqual(far.material, material);
    view.range.farDistance = Infinity;
    view.tick(0);
    assert.equal(far.material, material);
  });

  it("rejects distances that are not positive and increasing", () => {
    const { range } = makeStrip();
    for (const distances of [[8, 8], [16, 8], [0], [Infinity]]) {
      assert.throws(() => {
        range.coarseDistances = distances;
      }, RangeError);
    }
    assert.deepEqual(range.coarseDistances, [4]);
  });

  it("ignores the distances while the focus is null", () => {
    const view = makeStrip();
    view.focus = null;
    view.flush();
    assert.equal(coarseMeshes(view).length, 0);
  });

  it("rebuilds the coarse mesh over an edited chunk, in workers too", async() => {
    const expected = makeStrip();
    carveChunk(expected);
    expected.flush();
    const { createWorker } = inProcessWorkers();
    const view = makeStrip();
    const offloaded = makeStrip({
      meshing: { workers: { createWorker, count: 2 } }
    });
    view.flush();
    await meshInWorkers(offloaded);
    assert.ok(coarseMeshes(offloaded).length > 0);
    assert.deepEqual(meshSnapshot(offloaded), meshSnapshot(view));
    carveChunk(view);
    carveChunk(offloaded);
    view.flush();
    await meshInWorkers(offloaded);
    assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
    assert.deepEqual(meshSnapshot(offloaded), meshSnapshot(expected));
  });
});
