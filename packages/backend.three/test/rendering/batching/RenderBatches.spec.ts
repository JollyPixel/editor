// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { RenderBatches } from "../../../src/rendering/batching/RenderBatches.ts";

// CONSTANTS
const kBox = new THREE.BoxGeometry();
const kSphere = new THREE.SphereGeometry(1, 4, 4);

function setup() {
  const scene = new THREE.Scene();
  const nested = new WeakSet<THREE.Object3D>();
  const batches = new RenderBatches(scene, {
    stopAt: (object) => nested.has(object)
  });
  const material = new THREE.MeshStandardMaterial();

  function owner(
    x = 0
  ): THREE.Group {
    const root = new THREE.Group();
    root.position.x = x;
    scene.add(root);
    batches.track(root);

    return root;
  }

  return {
    scene,
    nested,
    batches,
    material,
    owner,
    sync(): THREE.BatchedMesh {
      scene.updateMatrixWorld();
      batches.sync();

      return batches.root.children[0] as THREE.BatchedMesh;
    },
    mesh(
      root: THREE.Object3D = owner(),
      own: THREE.Material | THREE.Material[] = material,
      geometry: THREE.BufferGeometry = kBox
    ): THREE.Mesh {
      const created = new THREE.Mesh(geometry, own as THREE.Material);
      root.add(created);

      return created;
    }
  };
}

function instanceX(
  batch: THREE.BatchedMesh,
  instanceId: number
): number {
  return new THREE.Vector3().setFromMatrixPosition(
    batch.getMatrixAt(instanceId, new THREE.Matrix4())
  ).x;
}

function visibilities(
  ...objects: THREE.Object3D[]
): boolean[] {
  return objects.map(({ visible }) => visible);
}

describe("RenderBatches", () => {
  test("draws meshes sharing a material as one batch and hides the originals", () => {
    const { scene, batches, material, sync, owner, mesh } = setup();
    const left = mesh(owner(1));
    const right = mesh(owner(5), material, kSphere);
    left.castShadow = true;
    right.castShadow = true;
    const batch = sync();

    assert.strictEqual(batches.root.parent, scene);
    assert.strictEqual(batch.material, material);
    assert.deepEqual([batch.castShadow, batch.sortObjects], [true, false]);
    assert.deepEqual(visibilities(left, right), [false, false]);
    assert.deepEqual([instanceX(batch, 0), instanceX(batch, 1)], [1, 5]);
    assert.deepEqual(
      batches.metrics.map((metric) => [metric.id, metric.sample?.()]),
      [["batches", 1], ["batchedMeshes", 2]]
    );
  });

  test("leaves a mesh alone when nothing shares its material", () => {
    const { scene, batches, sync, owner, mesh } = setup();
    const lonely = mesh();
    mesh(owner(), new THREE.MeshStandardMaterial());
    sync();

    assert.equal(lonely.visible, true);
    assert.equal(batches.batchCount, 0);
    assert.strictEqual(batches.root.parent, null);
    assert.equal(scene.children.length, 2);
  });

  test("exposes the original meshes for picking between frames without rebuilding", () => {
    const { batches, sync, mesh } = setup();
    const left = mesh();
    const right = mesh();
    right.visible = false;
    const batch = sync();
    batches.showSources();

    assert.equal(batches.root.parent, null);
    assert.deepEqual(visibilities(left, right), [true, false]);

    right.visible = true;
    assert.strictEqual(sync(), batch);
    assert.ok(batch.getVisibleAt(1));
    assert.deepEqual(visibilities(left, right), [false, false]);
  });

  test("follows moved and hidden owners on the next sync, and owns the mesh visible flag", () => {
    const { sync, owner, mesh } = setup();
    const moving = owner();
    const hidden = owner();
    mesh(moving);
    mesh(hidden);
    const invisible = mesh();
    invisible.visible = false;
    const batch = sync();
    assert.deepEqual([0, 1, 2].map((id) => batch.getVisibleAt(id)), [true, true, false]);

    moving.position.x = 7;
    hidden.visible = false;
    invisible.visible = true;
    assert.strictEqual(sync(), batch);
    assert.equal(instanceX(batch, 0), 7);
    assert.deepEqual([0, 1, 2].map((id) => batch.getVisibleAt(id)), [true, false, false]);
    assert.equal(invisible.visible, false);
  });

  test("takes a mesh out once a property of its batch changes, restoring it", () => {
    for (const change of [
      { material: new THREE.MeshStandardMaterial() },
      { castShadow: true },
      { receiveShadow: true },
      { renderOrder: 1 }
    ]) {
      const { batches, sync, mesh } = setup();
      const changed = mesh();
      const kept = mesh();
      sync();
      Object.assign(changed, change);
      sync();

      assert.deepEqual(visibilities(changed, kept), [true, true], Object.keys(change)[0]);
      assert.equal(batches.batchCount, 0);
    }
  });

  test("follows meshes added, given children and removed at any depth", () => {
    const { batches, sync, owner, mesh } = setup();
    const first = mesh();
    const group = new THREE.Group();
    owner().add(group);
    sync();
    assert.equal(batches.batchedCount, 0);

    const deep = mesh(group);
    sync();
    assert.equal(batches.batchedCount, 2);
    assert.equal(deep.visible, false);

    const label = new THREE.Sprite();
    first.add(label);
    sync();
    assert.equal(batches.batchedCount, 0, "hiding a mesh would hide its children");
    assert.equal(first.visible, true);
    label.removeFromParent();
    sync();
    assert.equal(batches.batchedCount, 2);

    group.removeFromParent();
    sync();
    assert.equal(batches.batchCount, 0);
    assert.equal(deep.visible, true);
  });

  test("adds a mesh to a batch with room left without rebuilding it", () => {
    const { batches, sync, mesh } = setup();
    for (let index = 0; index < 4; index++) {
      mesh();
    }
    const batch = sync();
    const extra = mesh();

    assert.strictEqual(sync(), batch);
    assert.equal(batches.batchedCount, 5);
    extra.removeFromParent();
    assert.strictEqual(sync(), batch);
    assert.equal(batch.instanceCount, 4);
    mesh();
    mesh();
    mesh();
    assert.notStrictEqual(sync(), batch);
    assert.equal(batches.batchedCount, 7);
  });

  test("never enters nested owners nor batches what it cannot draw", () => {
    const { batches, nested, material, sync, owner, mesh } = setup();
    const root = owner();
    const child = new THREE.Group();
    nested.add(child);
    root.add(child);
    mesh(child);
    mesh(root);
    mesh(root, [material, material]);
    root.add(new THREE.InstancedMesh(kBox, material, 1));
    const partial = kBox.clone();
    partial.setDrawRange(0, 3);
    mesh(root, material, partial);
    mesh(root, material, new THREE.BufferGeometry());
    sync();

    assert.equal(batches.batchCount, 0);
  });

  test("restores the meshes once their owner is untracked", () => {
    const { batches, sync, owner, mesh } = setup();
    const left = owner();
    const meshes = [mesh(left), mesh()];
    sync();
    batches.untrack(left);
    batches.untrack(left);
    sync();

    assert.deepEqual(visibilities(...meshes), [true, true]);
    assert.strictEqual(batches.root.parent, null);
  });
});
