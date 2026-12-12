// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import * as THREE from "three";

// Import Internal Dependencies
import { createPrefabScenes } from "../helpers/prefabScenes.ts";
import { createProbeBinding } from "../helpers/probeComponents.ts";
import { RenderCost } from "../../src/features/rendering/RenderCost.ts";

describe("SceneBinding batches", () => {
  test("batches external template copies while keeping their actors available between frames", () => {
    const library = new SceneDocument();
    const id = library.addTemplate({ name: "Reed" })!;
    library.changeExported(id, true);
    library.changeRender(id, { static: true, batch: true });
    const level = new SceneDocument();
    const parentId = level.addFolder({ name: "Bank" })!;
    const ids = Array.from({ length: 7 }, (_, index) => level.addActor({
      name: `Reed ${index}`,
      parentId,
      template: { id, scene: { id: "garden", kind: "scene" } }
    })!);
    const { scenes } = createPrefabScenes({ garden: library });
    const { binding, world } = createProbeBinding(level, scenes);
    const { batches } = world.sceneManager.graph;
    const material = new THREE.MeshStandardMaterial();
    const geometry = new THREE.BoxGeometry();
    const meshes = ids.map((actorId) => {
      const mesh = new THREE.Mesh(geometry, material);
      binding.actor(actorId)!.node.object3D.add(mesh);

      return mesh;
    });

    batches.sync();
    binding.recordFrame(13);
    assert.equal(binding.drawCalls, 13);
    assert.equal(binding.batchCount, 1);
    assert.equal(batches.batchedCount, 7);
    batches.showSources();
    for (const [index, mesh] of meshes.entries()) {
      assert.ok(mesh.visible);
      assert.equal(binding.findActorId(mesh), ids[index]);
    }
    const cost = RenderCost.measure(level.tree, binding.drawnMeshes());
    assert.equal(cost.groups[0].batched, true);
    assert.equal(cost.materials, 1);
    assert.equal(cost.meshes, 7);

    library.changeRender(id, { batch: false });
    batches.sync();
    assert.equal(batches.batchCount, 0);
    binding.dispose();
  });

  test("tracks folder changes without freezing editable transforms", () => {
    const level = new SceneDocument();
    const parentId = level.addFolder({ name: "Canopy" })!;
    const left = level.addActor({ name: "Left", parentId })!;
    const right = level.addActor({ name: "Right", parentId })!;
    const { binding, world } = createProbeBinding(level);
    const { batches } = world.sceneManager.graph;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    binding.actor(left)!.node.object3D.add(mesh);
    binding.actor(right)!.node.object3D.add(mesh.clone());
    batches.sync();
    assert.equal(batches.batchCount, 0);
    level.changeRender(parentId, { static: true, batch: true });
    batches.sync();
    assert.equal(batches.batchCount, 1);
    assert.ok(binding.actor(left)!.node.object3D.matrixAutoUpdate);
    level.changeRender(left, { batch: false });
    batches.sync();
    assert.equal(batches.batchCount, 0);
    assert.ok(mesh.visible);
    binding.dispose();
  });
});
