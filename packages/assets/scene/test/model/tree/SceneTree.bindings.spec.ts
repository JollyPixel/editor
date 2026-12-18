// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isSceneActor,
  isSceneTemplate
} from "#src/index.ts";
import {
  actor,
  component,
  loadedTree,
  sampleActors
} from "../../helpers/scene.ts";

// CONSTANTS
const kHouse = { id: "house", kind: "scene" };

function bind(
  source: string
) {
  return {
    component: source,
    output: "slice"
  };
}

describe("SceneTree.apply bindings", () => {
  test("merges the bindings given, and leaves no field once nothing is bound", () => {
    const tree = loadedTree(sampleActors());

    tree.apply({ action: "component-bindings-changed", id: "light", bindings: { banks: bind("mesh") } });
    tree.apply({ action: "component-bindings-changed", id: "light", bindings: { foam: bind("mesh") } });
    tree.apply({ action: "component-bindings-changed", id: "light", bindings: { banks: null } });
    assert.deepEqual(tree.component("light")?.bindings, { foam: bind("mesh") });

    tree.apply({ action: "component-bindings-changed", id: "light", bindings: { foam: null } });
    assert.deepEqual(tree.component("light"), sampleActors()[0].components[0]);
  });
});

describe("SceneTree.copySubtree with bindings", () => {
  test("points bindings inside the copy at the copied components", () => {
    const tree = loadedTree([
      actor("island", { components: [component("terrain")] }),
      actor("water", {
        parentId: "island",
        components: [{
          ...component("surface"),
          bindings: {
            banks: bind("terrain"),
            foam: bind("reef"),
            shore: bind("house/yard"),
            none: null
          }
        }]
      }),
      actor("house", {
        parentId: "island",
        prefab: kHouse,
        overrides: {
          components: {
            pool: {
              data: { depth: 2 },
              bindings: { banks: bind("terrain"), shore: bind("house/yard") }
            }
          }
        }
      }),
      actor("sea", { components: [component("reef")] })
    ]);

    const [island, water, house] = tree.copySubtree("island").filter(isSceneActor);
    const terrain = island.components[0].id;

    assert.notStrictEqual(terrain, "terrain");
    assert.deepEqual(water.components[0].bindings, {
      banks: bind(terrain),
      foam: bind("reef"),
      shore: bind(`${house.id}/yard`),
      none: null
    });
    assert.ok(!isSceneTemplate(house));
    assert.deepEqual(house.overrides, {
      components: {
        pool: {
          data: { depth: 2 },
          bindings: { banks: bind(terrain), shore: bind(`${house.id}/yard`) }
        }
      }
    });
  });
});
