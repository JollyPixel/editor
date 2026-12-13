// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { RenderCost } from "../../src/features/rendering/RenderCost.ts";
import type { DrawnMesh } from "../../src/scene/drawnMeshes.ts";

function crates(
  actorId: string,
  count: number
): DrawnMesh[] {
  return Array.from({ length: count }, () => {
    return {
      actorId,
      material: "wood",
      geometry: "box"
    };
  });
}

function createScene() {
  const document = new SceneDocument();
  const propsId = document.addFolder({ name: "Props" });
  assert.ok(propsId !== null);
  const crateId = document.addActor({ name: "Crate", parentId: propsId });
  assert.ok(crateId !== null);
  const lampId = document.addActor({ name: "Lamp" });
  assert.ok(lampId !== null);
  const treeId = document.addTemplate({ name: "Tree" });
  assert.ok(treeId !== null);
  const forestId = document.addActor({ name: "Forest", template: { id: treeId } });
  assert.ok(forestId !== null);

  return {
    document,
    ids: {
      propsId,
      crateId,
      lampId,
      treeId,
      forestId
    }
  };
}

describe("RenderCost", () => {
  test("groups meshes by folder and template, the biggest first", () => {
    const { document, ids } = createScene();
    const cost = RenderCost.measure(document.tree, [
      ...crates(ids.crateId, 3),
      ...crates(ids.forestId, 4),
      { actorId: ids.lampId, material: "glass", geometry: "bulb" }
    ]);

    assert.deepEqual(cost.groups.map(({ name, kind, meshes }) => [name, kind, meshes]), [
      ["Tree", "template", 4],
      ["Props", "folder", 3],
      ["Scene", "scene", 1]
    ]);
    assert.equal(cost.meshes, 8);
    assert.equal(cost.materials, 2);
  });

  test("counts one batched draw per material and geometry pair", () => {
    const { document, ids } = createScene();
    const cost = RenderCost.measure(document.tree, [
      ...crates(ids.crateId, 3),
      { actorId: ids.crateId, material: "wood", geometry: "lid" }
    ]);

    assert.deepEqual(cost.groups.map(({ materials, batchedDraws }) => [materials, batchedDraws]), [[1, 2]]);
  });

  test("suggests batching a group only while it is not batched and batching saves draws", () => {
    const { document, ids } = createScene();
    const meshes = [
      ...crates(ids.crateId, 3),
      ...crates(ids.lampId, 5),
      ...crates(ids.forestId, 2)
    ];

    const cost = RenderCost.measure(document.tree, meshes);
    assert.deepEqual(
      [...cost.suggestions()].map(({ id, savedDraws }) => [id, savedDraws]),
      [[ids.propsId, 2]]
    );
    assert.equal(cost.savedDraws, 2);

    document.changeRender(ids.propsId, { batch: true });
    const batched = RenderCost.measure(document.tree, meshes);

    assert.deepEqual([...batched.suggestions()], []);
    assert.equal(batched.groups.find(({ id }) => id === ids.propsId)?.batched, true);
  });

  test("inherits the batch hint of an enclosing folder", () => {
    const { document } = createScene();
    const levelId = document.addFolder({ name: "Level" });
    assert.ok(levelId !== null);
    document.changeRender(levelId, { batch: true });
    const innerId = document.addFolder({ name: "Inner", parentId: levelId });
    assert.ok(innerId !== null);
    const actorId = document.addActor({ name: "Rock", parentId: innerId });
    assert.ok(actorId !== null);

    const cost = RenderCost.measure(document.tree, crates(actorId, 3));

    assert.deepEqual(cost.groups.map(({ name, batched }) => [name, batched]), [["Inner", true]]);
  });

  test("reads the hints of the actors, as Play does", () => {
    const { document, ids } = createScene();
    const meshes = crates(ids.crateId, 3);

    document.changeRender(ids.crateId, { batch: true });
    assert.deepEqual([...RenderCost.measure(document.tree, meshes).suggestions()], []);

    document.changeRender(ids.propsId, { batch: true });
    document.changeRender(ids.crateId, { batch: false });
    const opted = RenderCost.measure(document.tree, meshes);

    assert.equal(opted.groups[0]?.batched, false);
  });
});
