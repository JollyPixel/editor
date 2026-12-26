// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { RenderCost } from "#src/features/rendering/RenderCost.ts";
import type { DrawnMesh } from "#src/scene/drawnMeshes.ts";

function createScene() {
  const document = new SceneDocument();
  document.addFolder({ id: "props", name: "Props" });
  document.addActor({ id: "crate", name: "Crate", parentId: "props" });
  document.addActor({ id: "lamp", name: "Lamp" });
  document.addTemplate({ id: "tree", name: "Tree" });
  document.addActor({ id: "forest", name: "Forest", template: { id: "tree" } });

  return {
    document,
    measure: (...meshes: DrawnMesh[][]) => RenderCost.measure(document.tree, meshes.flat())
  };
}

function crates(
  actorId: string,
  length: number,
  geometry = "box",
  material = "wood"
): DrawnMesh[] {
  return Array.from({ length }, () => {
    return { actorId, material, geometry };
  });
}

describe("RenderCost", () => {
  test("groups meshes by folder and template, the biggest first, and counts their batched draws", () => {
    const { measure } = createScene();

    const cost = measure(
      crates("crate", 2),
      crates("crate", 1, "lid"),
      crates("forest", 4),
      crates("lamp", 1, "bulb", "glass")
    );

    assert.deepEqual(
      cost.groups.map(({ name, kind, meshes, materials, batchedDraws }) => [
        name,
        kind,
        meshes,
        materials,
        batchedDraws
      ]),
      [
        ["Tree", "template", 4, 1, 1],
        ["Props", "folder", 3, 1, 2],
        ["Scene", "scene", 1, 1, 1]
      ]
    );
    assert.deepEqual([cost.meshes, cost.materials], [8, 2]);
  });

  test("suggests batching a group only while it is not batched and batching saves draws", () => {
    const { document, measure } = createScene();
    const meshes = [crates("crate", 3), crates("lamp", 5), crates("forest", 2)];

    const cost = measure(...meshes);
    assert.deepEqual([...cost.suggestions()].map(({ id, savedDraws }) => [id, savedDraws]), [["props", 2]]);
    assert.equal(cost.savedDraws, 2);

    document.changeRender("props", { batch: true });
    const batched = measure(...meshes);
    assert.deepEqual([...batched.suggestions()], []);
    assert.equal(batched.groups.find(({ id }) => id === "props")?.batched, true);
  });

  test("reads the hints of the actors as Play does, inherited from an enclosing folder", () => {
    const { document, measure } = createScene();
    function isBatched(
      id = "crate"
    ): boolean {
      return measure(crates(id, 3)).groups[0].batched;
    }

    document.changeRender("crate", { batch: true });
    assert.equal(isBatched(), true);

    document.changeRender("props", { batch: true });
    document.changeRender("crate", { batch: false });
    assert.equal(isBatched(), false);

    document.addFolder({ id: "inner", name: "Inner", parentId: "props" });
    document.addActor({ id: "crate-2", name: "Crate 2", parentId: "inner" });
    assert.equal(isBatched("crate-2"), true);
  });
});
