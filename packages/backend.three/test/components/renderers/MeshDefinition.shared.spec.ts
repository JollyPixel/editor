// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Actor, Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { MeshDefinition } from "../../../src/components/renderers/mesh/MeshDefinition.ts";
import { createThreeSceneSetup } from "../../helpers/scene/threeSceneSetup.ts";

function standardMaterial(
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
): THREE.MeshStandardMaterial {
  const { material } = mesh;
  assert.ok(material instanceof THREE.MeshStandardMaterial);

  return material;
}

describe("Components.MeshDefinition shared resources", () => {
  function createPair(
    left: Systems.JSONObject,
    right: Systems.JSONObject
  ) {
    const { world } = createThreeSceneSetup();
    const definition = new MeshDefinition();
    function build(
      name: string,
      data: Systems.JSONObject
    ) {
      return definition.create(
        new Actor(world as any, { name }),
        definition.parse(data),
        {
          mode: "play",
          preview: false,
          bindings: Systems.ComponentBindings.NONE,
          assets: new Systems.ComponentAssets(definition.assets, {}, {
            resolve: () => null
          })
        }
      );
    }

    return {
      definition,
      left: build("left", left),
      right: build("right", right)
    };
  }

  test("actors with the same settings share one material and one geometry", () => {
    const data = {
      geometry: { kind: "sphere" },
      material: { color: "#ff0000" }
    };
    const { left, right } = createPair(data, data);

    assert.strictEqual(left.threeMesh.material, right.threeMesh.material);
    assert.strictEqual(left.threeMesh.geometry, right.threeMesh.geometry);
  });

  test("a different color gets its own material", () => {
    const { left, right } = createPair(
      { material: { color: "#ff0000" } },
      { material: { color: "#00ff00" } }
    );

    assert.notStrictEqual(left.threeMesh.material, right.threeMesh.material);
  });

  test("apply moves one actor to another material, leaving the other unchanged", () => {
    const data = { material: { color: "#ff0000" } };
    const { definition, left, right } = createPair(data, data);
    const shared = right.threeMesh.material;

    definition.apply(left, definition.parse({ material: { color: "#0000ff" } }));

    assert.notStrictEqual(left.threeMesh.material, shared);
    assert.strictEqual(right.threeMesh.material, shared);
    assert.strictEqual(standardMaterial(right.threeMesh).color.getHexString(), "ff0000");
  });

  test("disposes a shared material only when its last actor is destroyed", () => {
    const data = { material: { color: "#ff0000" } };
    const { left, right } = createPair(data, data);
    let disposals = 0;
    left.threeMesh.material.addEventListener("dispose", () => disposals++);

    left.destroy();
    assert.equal(disposals, 0);

    right.destroy();
    assert.equal(disposals, 1);
  });
});
