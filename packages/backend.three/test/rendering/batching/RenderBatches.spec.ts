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
  function sync(): void {
    scene.updateMatrixWorld();
    batches.sync();
  }
  function owner(
    x = 0
  ): THREE.Group {
    const root = new THREE.Group();
    root.position.x = x;
    scene.add(root);
    batches.track(root);

    return root;
  }
  function mesh(
    root: THREE.Object3D,
    material: THREE.Material,
    geometry: THREE.BufferGeometry = kBox
  ): THREE.Mesh {
    const created = new THREE.Mesh(geometry, material);
    root.add(created);

    return created;
  }
  function built(): THREE.BatchedMesh[] {
    return batches.root.children as THREE.BatchedMesh[];
  }

  return { scene, nested, batches, sync, owner, mesh, built };
}

describe("RenderBatches", () => {
  test("exposes the original meshes for picking between frames without rebuilding", () => {
    const { batches, sync, owner, mesh, built } = setup();
    const material = new THREE.MeshStandardMaterial();
    const left = mesh(owner(), material);
    const right = mesh(owner(), material);
    right.visible = false;

    sync();
    const [batch] = built();
    batches.showSources();
    assert.equal(batches.root.parent, null);
    assert.ok(left.visible);
    assert.ok(!right.visible);
    right.visible = true;
    sync();
    assert.strictEqual(built()[0], batch);
    assert.ok(batch.getVisibleAt(1));
    assert.ok(!left.visible);
    assert.ok(!right.visible);
  });

  test("draws meshes sharing a material as one batch and hides the originals", () => {
    const { scene, batches, sync, owner, mesh, built } = setup();
    const material = new THREE.MeshStandardMaterial();
    const left = mesh(owner(1), material);
    const right = mesh(owner(5), material);

    sync();

    assert.equal(built().length, 1);
    assert.strictEqual(batches.root.parent, scene);
    assert.strictEqual(built()[0]!.material, material);
    assert.equal(left.visible, false);
    assert.equal(right.visible, false);
    assert.equal(batches.batchCount, 1);
    assert.equal(batches.batchedCount, 2);

    const placed = new THREE.Matrix4();
    built()[0]!.getMatrixAt(1, placed);
    assert.equal(new THREE.Vector3().setFromMatrixPosition(placed).x, 5);
  });

  test("leaves a mesh alone when nothing shares its material", () => {
    const { scene, batches, sync, owner, mesh } = setup();
    const lonely = mesh(owner(), new THREE.MeshStandardMaterial());
    mesh(owner(), new THREE.MeshStandardMaterial());

    sync();

    assert.equal(lonely.visible, true);
    assert.equal(batches.batchCount, 0);
    assert.strictEqual(batches.root.parent, null);
    assert.equal(scene.children.length, 2);
  });

  test("batches different geometries of one material together", () => {
    const { sync, owner, mesh, built } = setup();
    const material = new THREE.MeshStandardMaterial();
    mesh(owner(), material, kBox);
    mesh(owner(), material, kSphere);

    sync();

    assert.equal(built().length, 1);
    assert.equal(built()[0]!.instanceCount, 2);
  });

  test("follows moved and hidden owners on the next sync", () => {
    const { sync, owner, mesh, built } = setup();
    const material = new THREE.MeshStandardMaterial();
    const moving = owner();
    mesh(moving, material);
    const hidden = owner();
    mesh(hidden, material);
    sync();

    moving.position.x = 7;
    hidden.visible = false;
    sync();

    const batch = built()[0]!;
    const placed = new THREE.Matrix4();
    batch.getMatrixAt(0, placed);
    assert.equal(new THREE.Vector3().setFromMatrixPosition(placed).x, 7);
    assert.equal(batch.getVisibleAt(1), false);
  });

  test("takes a mesh out once its material changes, restoring it", () => {
    const { batches, sync, owner, mesh } = setup();
    const material = new THREE.MeshStandardMaterial();
    const changed = mesh(owner(), material);
    const kept = mesh(owner(), material);
    sync();

    changed.material = new THREE.MeshStandardMaterial();
    sync();

    assert.equal(changed.visible, true);
    assert.equal(kept.visible, true);
    assert.equal(batches.batchCount, 0);
  });

  test("picks up meshes added later and drops removed ones", () => {
    const { batches, sync, owner, mesh } = setup();
    const material = new THREE.MeshStandardMaterial();
    const first = owner();
    mesh(first, material);
    sync();
    assert.equal(batches.batchCount, 0);

    const added = mesh(owner(), material);
    sync();
    assert.equal(batches.batchedCount, 2);

    added.removeFromParent();
    sync();
    assert.equal(batches.batchCount, 0);
    assert.equal(added.visible, true);
  });

  test("follows meshes added and removed deep under an owner", () => {
    const { batches, sync, owner, mesh } = setup();
    const material = new THREE.MeshStandardMaterial();
    mesh(owner(), material);
    const group = new THREE.Group();
    owner().add(group);
    sync();

    const deep = mesh(group, material);
    sync();
    assert.equal(batches.batchedCount, 2);
    assert.equal(deep.visible, false);

    group.removeFromParent();
    sync();
    assert.equal(batches.batchCount, 0);
    assert.equal(deep.visible, true);
  });

  test("never batches a mesh with children, which hiding it would hide", () => {
    const { batches, sync, owner, mesh } = setup();
    const material = new THREE.MeshStandardMaterial();
    const parent = mesh(owner(), material);
    mesh(owner(), material);
    sync();
    assert.equal(batches.batchedCount, 2);

    const label = new THREE.Sprite();
    parent.add(label);
    sync();

    assert.equal(parent.visible, true);
    assert.equal(batches.batchCount, 0);
  });

  test("owns the visible flag of a batched mesh", () => {
    const { sync, owner, mesh, built } = setup();
    const material = new THREE.MeshStandardMaterial();
    const hidden = mesh(owner(), material);
    hidden.visible = false;
    const shown = mesh(owner(), material);
    sync();

    hidden.visible = true;
    sync();

    assert.equal(hidden.visible, false);
    assert.equal(built()[0]!.getVisibleAt(0), false);
    assert.equal(built()[0]!.getVisibleAt(1), true);
    assert.equal(shown.visible, false);
  });

  test("adds a mesh to a batch with room left without rebuilding it", () => {
    const { batches, sync, owner, mesh, built } = setup();
    const material = new THREE.MeshStandardMaterial();
    for (let index = 0; index < 4; index++) {
      mesh(owner(), material);
    }
    sync();
    const [batch] = built();

    mesh(owner(), material);
    sync();

    assert.strictEqual(built()[0], batch);
    assert.equal(batches.batchedCount, 5);
  });

  test("never enters nested owners nor meshes it cannot batch", () => {
    const { batches, nested, sync, owner, mesh } = setup();
    const material = new THREE.MeshStandardMaterial();
    const root = owner();
    const child = new THREE.Group();
    nested.add(child);
    root.add(child);
    mesh(child, material);
    mesh(root, material);
    const multi = new THREE.Mesh(kBox, [material, material]);
    root.add(multi);

    sync();

    assert.equal(batches.batchCount, 0);
  });

  test("restores the meshes once their owner is untracked", () => {
    const { batches, sync, owner, mesh } = setup();
    const material = new THREE.MeshStandardMaterial();
    const left = owner();
    const leftMesh = mesh(left, material);
    const rightMesh = mesh(owner(), material);
    sync();

    batches.untrack(left);
    sync();

    assert.equal(leftMesh.visible, true);
    assert.equal(rightMesh.visible, true);
    assert.strictEqual(batches.root.parent, null);
  });

  test("reports its batches as metrics", () => {
    const { batches } = setup();

    assert.deepEqual(
      batches.metrics.map((metric) => metric.id),
      ["batches", "batchedMeshes"]
    );
  });
});
