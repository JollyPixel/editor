// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SceneTransform } from "#src/index.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  component,
  folder,
  loadedTree,
  sampleActors
} from "../../helpers/scene.ts";

// CONSTANTS
const kTransform = SceneTransform.create();
const kAnchor = { component: "mesh", key: "object:spawn" };

function foldedActors() {
  return [
    ...sampleActors(),
    folder("F"),
    folder("G", { parentId: "F" }),
    actor("D", { parentId: "G" }),
    folder("H", { parentId: "A" }),
    actor("E", { parentId: "H" }),
    actor("P", { prefab: { id: "scene-2", kind: "scene" } })
  ];
}

describe("SceneTree.accepts a folder", () => {
  const cases: [string, SceneCommand, boolean][] = [
    ["a folder under an actor", {
      action: "node-added",
      nodes: [folder("N", { parentId: "A" })]
    }, true],
    ["an actor under a folder", {
      action: "node-added",
      nodes: [actor("N", { parentId: "F" })]
    }, true],
    ["a folder under a prefab instance", {
      action: "node-added",
      nodes: [folder("N", { parentId: "P" })]
    }, false],
    ["an anchored actor added under a folder", {
      action: "node-added",
      nodes: [folder("N", { parentId: "A" }), actor("M", { parentId: "N", anchor: kAnchor })]
    }, false],
    ["an anchored actor moved under a folder", {
      action: "node-moved",
      id: "C",
      parentId: "H",
      transform: kTransform,
      anchor: kAnchor
    }, false],
    ["a folder move without a transform", {
      action: "node-moved",
      id: "F",
      parentId: "A"
    }, true],
    ["a folder move with a transform", {
      action: "node-moved",
      id: "F",
      parentId: "A",
      transform: kTransform
    }, false],
    ["a folder move rebasing the actors it holds", {
      action: "node-moved",
      id: "F",
      parentId: "A",
      transforms: [{ id: "D", transform: kTransform }]
    }, true],
    ["a folder move rebasing an actor it does not hold", {
      action: "node-moved",
      id: "F",
      parentId: "A",
      transforms: [{ id: "C", transform: kTransform }]
    }, false],
    ["an actor move rebasing other actors", {
      action: "node-moved",
      id: "C",
      parentId: "A",
      transform: kTransform,
      transforms: [{ id: "B", transform: kTransform }]
    }, false],
    ["an actor move without a transform", {
      action: "node-moved",
      id: "C",
      parentId: "F"
    }, false],
    ["a transform of a folder", {
      action: "actor-transformed",
      id: "F",
      transform: { position: { x: 1, y: 0, z: 0 } }
    }, false],
    ["a component on a folder", {
      action: "component-added",
      actorId: "F",
      component: component("c")
    }, false]
  ];

  for (const [name, command, expected] of cases) {
    test(`${expected ? "accepts" : "refuses"} ${name}`, () => {
      assert.equal(loadedTree(foldedActors()).accepts(command), expected);
    });
  }
});

describe("SceneTree folders", () => {
  test("resolves the actor parent of an actor through its folders", () => {
    const tree = loadedTree(foldedActors());

    assert.equal(tree.actorParentId("D"), null);
    assert.equal(tree.actorParentId("E"), "A");
    assert.equal(tree.actorParentId("B"), "A");
  });

  test("lists the actors under a node, looking through nested folders", () => {
    const tree = loadedTree(foldedActors());
    function childIds(id: string | null): string[] {
      return Array.from(tree.childActors(id), (actor) => actor.id);
    }

    assert.deepEqual(childIds("F"), ["D"]);
    assert.deepEqual(childIds("A"), ["B", "E"]);
    assert.deepEqual(childIds(null), ["A", "C", "D", "P"]);
  });

  test("rebases the actors of a moved folder in the same command", () => {
    const tree = loadedTree(foldedActors());
    const transform = SceneTransform.create({ position: { x: 4, y: 0, z: 0 } });

    tree.apply({
      action: "node-moved",
      id: "F",
      parentId: "A",
      transforms: [{ id: "D", transform }]
    });

    assert.equal(tree.node("F")?.parentId, "A");
    assert.deepEqual(tree.actor("D")?.transform, transform);
  });

  test("hides the nodes below a hidden folder, at any depth", () => {
    const tree = loadedTree(foldedActors());

    tree.apply({ action: "node-visibility", id: "F", visible: false });

    assert.equal(tree.hiddenByFolder("D"), true);
    assert.equal(tree.hiddenByFolder("G"), true);
    assert.equal(tree.hiddenByFolder("F"), false);
    assert.equal(tree.hiddenByFolder("E"), false);
  });

  test("copies a folder with its actors under new ids", () => {
    const tree = loadedTree(foldedActors());

    const [copy, inner, child] = tree.copySubtree("F");

    assert.equal(copy.kind, "folder");
    assert.equal(copy.name, "F (1)");
    assert.equal(inner.parentId, copy.id);
    assert.equal(child.parentId, inner.id);
    assert.ok([copy, inner, child].every(({ id }) => !tree.has(id)));
  });
});
