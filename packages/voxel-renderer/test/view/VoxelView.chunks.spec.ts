// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import {
  PulledChunkGeometry,
  PulledChunkMesh
} from "../../src/view/meshing/index.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import {
  chunkMeshes,
  fillChunks,
  makeView,
  placeCube,
  readChunkCoords,
  type ViewTestOptions
} from "../helpers/view.ts";
import {
  CHUNK_SIZE as kChunkSize,
  CUBE_ID as kCubeId,
  LEAVES_ID as kLeavesId
} from "../helpers/ids.ts";

// CONSTANTS
const kSpentBudget = { budgetMs: Number.MIN_VALUE };
const kLastChunkX = 3 * kChunkSize;

function makeFilledView(
  chunks: number,
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView(options);
  fillChunks(view, "Ground", chunks);

  return view;
}

function meshAt(
  view: VoxelView,
  x: number
): THREE.Mesh {
  const mesh = chunkMeshes(view).find((candidate) => candidate.position.x === x);
  assert.ok(mesh, `a chunk mesh must sit at x=${x}`);

  return mesh;
}

describe("VoxelView - chunk meshes", () => {
  it("places pulled meshes at their chunk origin, sharing templates and material", () => {
    const view = makeView();
    const ground = view.document.world.findLayer("Ground");
    assert.ok(ground);
    ground.position = { x: 1, y: 2, z: 3 };
    placeCube(view, "Ground", { x: 10, y: 2, z: 3 });
    placeCube(view, "Ground", { x: 1, y: 2, z: 3 });
    view.flush();
    const [first, second] = [meshAt(view, 1), meshAt(view, 9)];
    assert.deepEqual(second.position.toArray(), [9, 2, 3]);
    assert.ok(first instanceof PulledChunkMesh && second instanceof PulledChunkMesh);
    assert.ok("positionNode" in first.material && first.material.positionNode);
    assert.equal(first.material, second.material);
    assert.notEqual(first.geometry, second.geometry);
    assert.equal(first.geometry.templates, second.geometry.templates);
    const [hit] = new THREE.Raycaster(
      new THREE.Vector3(10.5, 5, 3.5),
      new THREE.Vector3(0, -1, 0)
    ).intersectObject(view.root, true);
    assert.equal(hit.point.y, 3);
    assert.deepEqual(hit.normal?.toArray(), [0, 1, 0]);
  });

  it("disposes an emptied chunk's geometry, and the rest with the view", () => {
    const view = makeFilledView(2);
    view.flush();
    const disposed: number[] = [];
    for (const { geometry, position } of chunkMeshes(view)) {
      geometry.addEventListener("dispose", () => disposed.push(position.x));
    }
    view.document.world.removeVoxel("Ground", { position: { x: 0, y: 0, z: 0 } });
    view.tick(0);
    assert.deepEqual(disposed, [0]);
    view.dispose();
    assert.deepEqual(disposed, [0, kChunkSize]);
    assert.deepEqual(chunkMeshes(view), []);
  });
});

describe("VoxelView - chunk rebuilds", () => {
  it("meshes a dirty chunk once, moving meshVersion only with its meshes", () => {
    const view = makeFilledView(1);
    view.tick(0);
    const meshes = chunkMeshes(view);
    const { meshVersion } = view;
    assert.equal(meshes.length, 1);
    assert.ok(meshVersion > 0);
    view.tick(0);
    assert.deepEqual(chunkMeshes(view), meshes);
    assert.equal(view.meshVersion, meshVersion);
    view.document.world.removeVoxel("Ground", { position: { x: 0, y: 0, z: 0 } });
    view.flush();
    assert.ok(view.meshVersion > meshVersion);
  });

  it("builds the whole world on init and flush, nearest the focus first", () => {
    for (const method of ["init", "flush"] as const) {
      const view = makeFilledView(4, { meshing: kSpentBudget });
      view.focus = { x: 14, y: 2, z: 2 };
      view[method]();
      assert.deepEqual(
        chunkMeshes(view).map(readChunkCoords),
        ["3,0,0", "2,0,0", "1,0,0", "0,0,0"]
      );
      assert.equal(view.pendingRebuilds, 0);
    }
  });

  it("does not rebuild a chunk unloaded while it was queued", () => {
    const view = makeFilledView(3, { meshing: kSpentBudget });
    view.tick(0);
    assert.equal(view.pendingRebuilds, 2);
    for (const x of [4, 8]) {
      view.document.world.removeVoxel("Ground", { position: { x, y: 0, z: 0 } });
    }
    view.flush();
    assert.equal(view.pendingRebuilds, 0);
    assert.equal(chunkMeshes(view).length, 1);
  });

  it("whenIdle() waits for dirty chunks, queued or not, and for nothing else", async() => {
    const view = makeFilledView(0, { meshing: kSpentBudget });
    await view.whenIdle();
    fillChunks(view, "Ground", 3);
    let idle = false;
    const pending = view.whenIdle().then(() => {
      idle = true;
    });
    for (const queued of [0, 2, 1]) {
      await Promise.resolve();
      assert.equal(view.pendingRebuilds, queued);
      assert.equal(idle, false);
      view.tick(0);
    }
    await pending;
    assert.equal(chunkMeshes(view).length, 3);
  });
});

describe("VoxelView - single draw face limit", () => {
  it("switches existing meshes at the inclusive limit without rebuilding", () => {
    let frames = 0;
    const view = makeFilledView(1, { requestFrame: () => frames++ });
    view.flush();
    const { meshVersion, rendering } = view;
    const { geometry } = meshAt(view, 0);
    assert.ok(geometry instanceof PulledChunkGeometry);
    const pulled = geometry;
    const { faceCount } = pulled;
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(5, 5, 5);
    camera.updateMatrixWorld();
    function countDraws(
      side: THREE.Side = THREE.FrontSide,
      split = false
    ): number {
      const records: number[] = [];
      pulled.selectFacing(camera, new THREE.Matrix4(), side, records, split);
      if (records.length === 1) {
        assert.equal(pulled.ranges.faces(records[0]), pulled.faceCount);
      }

      return records.length;
    }
    assert.equal(rendering.singleDrawMaxFaces, 0);
    assert.equal(countDraws(), 3);
    frames = 0;
    rendering.singleDrawMaxFaces = faceCount;
    rendering.singleDrawMaxFaces = faceCount + 0.5;
    assert.equal(frames, 1);
    assert.equal(countDraws(), 1);
    assert.equal(countDraws(THREE.BackSide), 1);
    assert.equal(countDraws(THREE.FrontSide, true), 3);
    rendering.singleDrawMaxFaces = faceCount - 1;
    assert.equal(countDraws(), 3);
    view.flush();
    assert.equal(view.meshVersion, meshVersion);
    assert.equal(meshAt(view, 0).geometry, geometry);
  });

  it("normalizes each view's limit independently", () => {
    const { rendering } = makeView({ rendering: { singleDrawMaxFaces: 64.5 } });
    assert.equal(rendering.singleDrawMaxFaces, 64);
    assert.equal(makeView().rendering.singleDrawMaxFaces, 0);
    for (const limit of [-1, Infinity, NaN]) {
      rendering.singleDrawMaxFaces = limit;
      assert.equal(rendering.singleDrawMaxFaces, 0);
    }
  });
});

describe("VoxelView - far materials", () => {
  function makeFarView(
    blockId = kCubeId
  ): VoxelView {
    const view = makeView({
      range: { farDistance: 1.5 },
      blocks: [
        makeBlockDef(kCubeId, "cube"),
        makeBlockDef(kLeavesId, "cube", { alphaMode: "blend" })
      ]
    });
    fillChunks(view, "Ground", 4, blockId);
    view.focus = { x: 2, y: 2, z: 2 };
    view.flush();

    return view;
  }

  it("swaps the materials beyond farDistance without remeshing", () => {
    const view = makeFarView();
    const [near, next, last] = [0, kChunkSize, kLastChunkX].map((x) => meshAt(view, x));
    const { material } = near;
    assert.equal(next.material, material);
    assert.notEqual(last.material, material);
    view.focus = { x: kLastChunkX + 2, y: 2, z: 2 };
    view.tick(0);
    assert.equal(meshAt(view, kLastChunkX), last);
    assert.equal(last.material, material);
    assert.notEqual(near.material, material);
    view.range.farDistance = Infinity;
    view.tick(0);
    assert.equal(near.material, material);
  });

  it("draws far blend blocks opaque", () => {
    const view = makeFarView(kLeavesId);
    const [near, far] = [0, kLastChunkX].map((x) => meshAt(view, x).material as THREE.Material);
    assert.equal(near.transparent, true);
    assert.equal(far.transparent, false);
    assert.equal(far.depthWrite, true);
  });
});
