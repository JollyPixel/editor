// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import type { VoxelColliderContext } from "../../src/view/collision/index.ts";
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

function makeCollidingView(): { view: VoxelView; fake: FakeCollider; } {
  const fake = makeFakeCollider();
  const view = makeView({ layers: ["Ground"], collider: () => fake.collider });

  return { view, fake };
}

describe("VoxelView - collider wiring", () => {
  it("invokes the factory once with the view's registries", () => {
    const contexts: VoxelColliderContext[] = [];
    const fake = makeFakeCollider();

    const view = makeView({
      layers: ["Ground"],
      collider: (context) => {
        contexts.push(context);

        return fake.collider;
      }
    });

    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].blockRegistry, view.document.blocks);
    assert.equal(contexts[0].shapeRegistry, view.shapes);
  });

  it("rebuilds collision for a dirty chunk at its world origin", () => {
    const { view, fake } = makeCollidingView();
    view.document.world.placeLayer("Ground", { x: 8, y: 0, z: 4 });
    placeCube(view, "Ground", { x: 8, y: 0, z: 4 });

    view.tick(0);

    assert.equal(fake.rebuilt.length, 1);
    const [[key, collision]] = fake.rebuilt;
    assert.equal(key, "cell:2,0,1");
    assert.deepEqual(collision.origin, { x: 8, y: 0, z: 4 });
    assert.equal(collision.chunks.length, 1);
    assert.ok(collision.geometries.size > 0);
  });

  it("hands one collision with every composited layer chunk of a cell", () => {
    const { view, fake } = makeCollidingView();
    view.document.world.addLayer("Top", { compositing: "replace" });
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    placeCube(view, "Top", { x: 0, y: 0, z: 0 });

    view.tick(0);

    assert.equal(fake.rebuilt.length, 1);
    const [[key, collision]] = fake.rebuilt;
    assert.equal(key, "cell:0,0,0");
    const topLayer = view.document.world.findLayer("Top");
    assert.ok(topLayer);
    const ground = view.document.world.findLayer("Ground");
    assert.ok(ground);
    assert.deepEqual(collision.chunks, [
      topLayer.chunkAt(0, 0, 0),
      ground.chunkAt(0, 0, 0)
    ]);
  });

  it("hands the chunks of the six neighbouring cells, by face", () => {
    const { view, fake } = makeCollidingView();
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    placeCube(view, "Ground", { x: 4, y: 0, z: 0 });

    view.flush();

    const origin = fake.rebuilt.find(([key]) => key === "cell:0,0,0");
    assert.ok(origin);
    const { neighbours } = origin[1];
    const groundLayer = view.document.world.findLayer("Ground");
    assert.ok(groundLayer);
    assert.deepEqual(neighbours[FACE.PosX], [
      groundLayer.chunkAt(1, 0, 0)
    ]);
    assert.equal(neighbours.flat().length, 1);
  });

  it("rebuilds the neighbouring collision after an edit on a chunk border", () => {
    const { view, fake } = makeCollidingView();
    placeCube(view, "Ground", { x: 3, y: 0, z: 0 });
    placeCube(view, "Ground", { x: 4, y: 0, z: 0 });
    view.flush();
    fake.rebuilt.length = 0;

    view.document.world.removeVoxel("Ground", { position: { x: 4, y: 0, z: 0 } });
    view.flush();

    assert.ok(fake.rebuilt.some(([key]) => key === "cell:0,0,0"));
  });

  it("rebuilds collision for a chunk that draws no face", () => {
    const { view, fake } = makeCollidingView();
    view.document.world.addLayer("Top", { compositing: "replace" });
    view.document.world.placeLayer("Ground", { x: 1, y: 0, z: 0 });
    placeCube(view, "Ground", { x: 1, y: 0, z: 0 });
    placeCube(view, "Top", { x: 1, y: 0, z: 0 });

    view.flush();

    const groundLayer = view.document.world.findLayer("Ground");
    assert.ok(groundLayer);
    const groundId = groundLayer.id;
    const ground = fake.rebuilt.find(([key]) => key === `layer:${groundId}:0,0,0`);
    assert.ok(ground);
    assert.equal(ground[1].geometries.size, 0);
    assert.ok(fake.live.has(ground[0]));
  });

  it("hands colliders indexed vertices relative to the chunk origin", () => {
    const { view, fake } = makeCollidingView();
    const groundLayer = view.document.world.findLayer("Ground");
    assert.ok(groundLayer);
    groundLayer.position = { x: 1, y: 2, z: 3 };
    placeCube(view, "Ground", { x: 10, y: 2, z: 3 });

    view.flush();

    const [[, collision]] = fake.rebuilt;
    const [geometry] = collision.geometries.values();
    const bounds = new THREE.Box3().setFromBufferAttribute(
      geometry.getAttribute("position") as THREE.BufferAttribute
    );
    const [{ cx, cy, cz }] = collision.chunks;
    assert.deepEqual([cx, cy, cz], [2, 0, 0]);
    assert.deepEqual(collision.origin, { x: 9, y: 2, z: 3 });
    const index = geometry.getIndex();
    assert.ok(index);
    assert.equal(index.count, 6 * 6);
    assert.equal(bounds.min.x, 1);
    assert.equal(bounds.max.x, 2);
  });

  it("expands collision geometries only when a collider reads them, once", (t) => {
    const expand = t.mock.method(PulledChunkGeometry.prototype, "toIndexedGeometry");
    const { view, fake } = makeCollidingView();
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });

    view.flush();

    assert.equal(expand.mock.callCount(), 0);
    const [[, collision]] = fake.rebuilt;
    assert.equal(collision.geometries, collision.geometries);
    assert.equal(expand.mock.callCount(), collision.geometries.size);
  });

  it("removes collision when a layer is hidden, without rebuilding it", () => {
    const { view, fake } = makeCollidingView();
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    view.tick(0);
    const rebuiltWhileVisible = fake.rebuilt.length;

    view.document.world.updateLayer("Ground", { visible: false });
    view.markAllChunksDirty();
    view.tick(0);

    assert.equal(fake.rebuilt.length, rebuiltWhileVisible);
    assert.equal(fake.live.size, 0);
  });

  it("removes collision for a chunk emptied of every voxel", () => {
    const { view, fake } = makeCollidingView();
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    view.tick(0);

    view.document.world.removeVoxel("Ground", { position: { x: 0, y: 0, z: 0 } });
    view.tick(0);

    assert.equal(fake.live.size, 0);
  });

  it("disposes the collider along with the view", () => {
    const { view, fake } = makeCollidingView();
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    view.tick(0);

    view.dispose();

    assert.equal(fake.disposeCalls, 1);
  });
});
