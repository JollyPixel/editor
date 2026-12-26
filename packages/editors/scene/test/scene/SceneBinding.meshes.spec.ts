// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { HighlightBoundingBox } from "@jolly-pixel/three";

// Import Internal Dependencies
import { RenderCost } from "#src/features/rendering/RenderCost.ts";
import { drawnMeshes } from "#src/scene/drawnMeshes.ts";
import { at } from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

describe("SceneBinding bounds", () => {
  test("bounds the given actors and the actors of a folder, an empty one by its position", () => {
    const { document, binding, addBox } = createSceneEditing();
    document.addFolder({ id: "props", name: "Props" });
    document.addActor({ id: "empty", name: "Empty", parentId: "props", transform: { position: at(4) } });
    document.addActor({ id: "box", name: "Box" });
    addBox("box");

    for (const id of ["empty", "props"]) {
      const { min, max } = binding.worldBounds([id, "box", "missing"]);
      assert.deepEqual([min.toArray(), max.toArray()], [[-1, -1, -1], [4, 1, 1]], id);
    }
    assert.ok(binding.worldBounds(["missing"]).isEmpty());
  });

  test("measures an actor's own meshes in its unscaled local space, without its overlays", () => {
    const { document, binding, addBox } = createSceneEditing();
    document.addActor({
      id: "crate",
      name: "Crate",
      transform: { position: at(5), scale: at(2, 2, 2) }
    });
    document.addActor({ id: "lid", name: "Lid", parentId: "crate" });
    document.addActor({ id: "empty", name: "Empty" });
    addBox("lid", [9, 9, 9]);
    const body = addBox("crate", [2, 1, 2]);
    body.position.y = 0.5;
    const target = binding.actor("crate")?.node.object3D;
    assert.ok(target);
    target.add(
      new THREE.Group().add(body),
      new THREE.LineSegments(new THREE.BoxGeometry(9, 9, 9))
    );
    new HighlightBoundingBox({ target, fillOpacity: 0.5 }).scale.multiplyScalar(2);

    const bounds = binding.contentBounds("crate");

    assert.ok(bounds);
    assert.deepEqual(
      [bounds.min, bounds.max].map(({ x, y, z }) => at(x, y, z)),
      [at(-1, 0, -1), at(1, 1, 1)]
    );
    assert.deepEqual(["empty", "missing"].map((id) => binding.contentBounds(id)), [null, null]);
  });
});

describe("SceneBinding batches", () => {
  test("batches external template copies while keeping their actors available between frames", () => {
    const garden = new SceneDocument();
    garden.addTemplate({ id: "reed", name: "Reed" });
    garden.changeExported("reed", true);
    garden.changeRender("reed", { static: true, batch: true });
    const { document, binding, world, addBox } = createSceneEditing(undefined, { scenes: { garden } });
    const { batches } = world.sceneManager.graph;
    document.addFolder({ id: "bank", name: "Bank" });
    const ids = Array.from({ length: 7 }, (_, index) => `reed-${index}`);
    const material = new THREE.MeshStandardMaterial();
    const geometry = new THREE.BoxGeometry();
    const meshes = ids.map((id) => {
      document.addActor({
        id,
        name: id,
        parentId: "bank",
        template: { id: "reed", scene: { id: "garden", kind: "scene" } }
      });

      return Object.assign(addBox(id), { geometry, material });
    });
    let frames = 0;
    binding.subscribe("frameChange", () => frames++);

    batches.sync();
    binding.recordFrame(13);
    binding.recordFrame(13);
    assert.deepEqual([binding.drawCalls, binding.batchCount, frames], [13, 1, 1]);
    assert.equal(batches.batchedCount, 7);
    batches.showSources();
    for (const [index, mesh] of meshes.entries()) {
      assert.ok(mesh.visible);
      assert.equal(binding.findActorId(mesh), ids[index]);
    }
    const cost = RenderCost.measure(document.tree, binding.drawnMeshes());
    assert.deepEqual([cost.groups[0].batched, cost.materials, cost.meshes], [true, 1, 7]);

    garden.changeRender("reed", { batch: false });
    batches.sync();
    assert.equal(batches.batchCount, 0);
    binding.dispose();
  });

  test("tracks folder changes without freezing editable transforms", () => {
    const { document, binding, world, addBox } = createSceneEditing();
    const { batches } = world.sceneManager.graph;
    document.addFolder({ id: "canopy", name: "Canopy" });
    document.addActor({ id: "left", name: "Left", parentId: "canopy" });
    document.addActor({ id: "right", name: "Right", parentId: "canopy" });
    const left = addBox("left");
    const { geometry, material } = left;
    Object.assign(addBox("right"), { geometry, material });
    function batchCount(): number {
      batches.sync();

      return batches.batchCount;
    }
    assert.equal(batchCount(), 0);

    document.changeRender("canopy", { static: true, batch: true });
    assert.equal(batchCount(), 1);
    assert.ok(binding.actor("left")?.node.object3D.matrixAutoUpdate);

    document.changeRender("left", { batch: false });
    assert.equal(batchCount(), 0);
    assert.ok(left.visible);

    document.changeRender("left", {});
    assert.equal(batchCount(), 1);
    binding.dispose();
    assert.equal(batchCount(), 0);
  });
});

test("drawnMeshes yields each visible mesh with its owner, material and geometry, without overlays", () => {
  function mesh(
    material: THREE.Material | THREE.Material[] = new THREE.MeshBasicMaterial()
  ): THREE.Mesh {
    return new THREE.Mesh(new THREE.BoxGeometry(), material);
  }
  const shared = new THREE.MeshBasicMaterial();
  const other = new THREE.MeshBasicMaterial();
  const first = mesh(shared);
  const second = mesh([shared, other]);
  const orphan = mesh();
  const hidden = new THREE.Group().add(mesh());
  hidden.visible = false;
  const target = new THREE.Group().add(first, second);
  new HighlightBoundingBox({ target, fillOpacity: 0.5 });

  const drawn = drawnMeshes(
    new THREE.Group().add(hidden, orphan, target),
    (object) => (object === orphan ? null : "crate")
  );

  assert.deepEqual([...drawn], [
    { actorId: "crate", material: String(shared.id), geometry: String(first.geometry.id) },
    { actorId: "crate", material: `${shared.id},${other.id}`, geometry: String(second.geometry.id) }
  ]);
});
