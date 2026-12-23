// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import type {
  VoxelChunkCollision,
  VoxelColliderContext
} from "../../src/view/collision/index.ts";
import { PulledChunkGeometry } from "../../src/view/meshing/index.ts";
import { FACE } from "../../src/document/geometry/faceDirection.ts";
import {
  makeFakeCollider,
  type FakeCollider
} from "../helpers/fakes.ts";
import {
  makeView,
  placeCube
} from "../helpers/view.ts";

interface CollidingView {
  view: VoxelView;
  fake: FakeCollider;
  contexts: VoxelColliderContext[];
}

function makeCollidingView(
  ...xs: number[]
): CollidingView {
  const fake = makeFakeCollider();
  const contexts: VoxelColliderContext[] = [];
  const view = makeView({
    collider: (context) => {
      contexts.push(context);

      return fake.collider;
    }
  });
  for (const x of xs) {
    placeCube(view, "Ground", { x, y: 0, z: 0 });
  }
  view.flush();

  return { view, fake, contexts };
}

function requireLayer(
  view: VoxelView,
  name = "Ground"
) {
  const layer = view.document.world.findLayer(name);
  assert.ok(layer);

  return layer;
}

function readCollision(
  fake: FakeCollider,
  key: string
): VoxelChunkCollision {
  const rebuilt = fake.rebuilt.findLast(([candidate]) => candidate === key);
  assert.ok(rebuilt, `${key} must be rebuilt`);

  return rebuilt[1];
}

describe("VoxelView - collider wiring", () => {
  it("creates one collider with the view's registries and disposes it", () => {
    const { view, fake, contexts } = makeCollidingView(0);
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].blockRegistry, view.document.blocks);
    assert.equal(contexts[0].shapeRegistry, view.shapes);
    view.dispose();
    assert.equal(fake.disposeCalls, 1);
  });

  it("hands indexed vertices relative to the world origin of the chunk", () => {
    const { view, fake } = makeCollidingView();
    view.document.world.placeLayer("Ground", { x: 1, y: 2, z: 3 });
    placeCube(view, "Ground", { x: 10, y: 2, z: 3 });
    view.flush();
    assert.equal(fake.rebuilt.length, 1);
    const collision = readCollision(fake, `layer:${requireLayer(view).id}:2,0,0`);
    assert.deepEqual(collision.origin, { x: 9, y: 2, z: 3 });
    const [geometry] = collision.geometries.values();
    assert.equal(geometry.getIndex()?.count, 6 * 6);
    geometry.computeBoundingBox();
    assert.deepEqual(geometry.boundingBox, new THREE.Box3(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(2, 1, 1)
    ));
  });

  it("hands every composited layer chunk of a cell, top first", () => {
    const { view, fake } = makeCollidingView();
    view.document.world.addLayer("Top", { compositing: "replace" });
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    placeCube(view, "Top", { x: 0, y: 0, z: 0 });
    view.tick(0);
    assert.equal(fake.rebuilt.length, 1);
    assert.deepEqual(readCollision(fake, "cell:0,0,0").chunks, [
      requireLayer(view, "Top").chunkAt(0, 0, 0),
      requireLayer(view).chunkAt(0, 0, 0)
    ]);
  });

  it("hands the chunks of the six neighbouring cells, by face", () => {
    const { view, fake } = makeCollidingView(0, 4);
    const { neighbours } = readCollision(fake, "cell:0,0,0");
    assert.deepEqual(neighbours[FACE.PosX], [requireLayer(view).chunkAt(1, 0, 0)]);
    assert.equal(neighbours.flat().length, 1);
  });

  it("rebuilds the neighbouring collision after an edit on a chunk border", () => {
    const { view, fake } = makeCollidingView(3, 4);
    fake.rebuilt.length = 0;
    view.document.world.removeVoxel("Ground", { position: { x: 4, y: 0, z: 0 } });
    view.flush();
    assert.deepEqual(fake.rebuilt.map(([key]) => key), ["cell:0,0,0"]);
    assert.deepEqual([...fake.live], ["cell:0,0,0"]);
  });

  it("keeps collision for a chunk that draws no face", () => {
    const { view, fake } = makeCollidingView();
    view.document.world.addLayer("Top", { compositing: "replace" });
    view.document.world.placeLayer("Ground", { x: 1, y: 0, z: 0 });
    placeCube(view, "Ground", { x: 1, y: 0, z: 0 });
    placeCube(view, "Top", { x: 1, y: 0, z: 0 });
    view.flush();
    const key = `layer:${requireLayer(view).id}:0,0,0`;
    assert.equal(readCollision(fake, key).geometries.size, 0);
    assert.ok(fake.live.has(key));
  });

  it("expands collision geometries only when a collider reads them, once", (t) => {
    const expand = t.mock.method(PulledChunkGeometry.prototype, "toIndexedGeometry");
    const collision = readCollision(makeCollidingView(0).fake, "cell:0,0,0");
    assert.equal(expand.mock.callCount(), 0);
    assert.equal(collision.geometries, collision.geometries);
    assert.equal(expand.mock.callCount(), 1);
  });

  it("removes the collision of a hidden layer without rebuilding it", () => {
    const { view, fake } = makeCollidingView(0);
    view.document.world.updateLayer("Ground", { visible: false });
    view.markAllChunksDirty();
    view.tick(0);
    assert.equal(fake.rebuilt.length, 1);
    assert.equal(fake.live.size, 0);
  });
});
