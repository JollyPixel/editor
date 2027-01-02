// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { decodeSceneTransfer } from "#src/contract/index.ts";
import {
  CopiedNodes,
  type SceneTree
} from "#src/index.ts";
import type {
  SceneNodeJSON,
  ScenePlainActorJSON
} from "#src/model/types.ts";
import {
  actor,
  at,
  bind,
  component,
  CONNECTION,
  folder,
  HOUSE,
  ids,
  LIBRARY,
  loadedTree,
  template
} from "../../helpers/scene.ts";

// CONSTANTS
const kOwnScene = { id: "level", kind: "scene" };

function carried(
  tree: SceneTree,
  ...copied: string[]
): CopiedNodes {
  const nodes = CopiedNodes.from(tree, copied, () => at(9));
  const transfer = decodeSceneTransfer(JSON.stringify(nodes));
  assert.ok(transfer instanceof CopiedNodes);

  return transfer;
}

function paste(
  nodes: CopiedNodes,
  tree: SceneTree,
  parentId: string | null = null
) {
  const pasted = nodes.pasteInto({
    tree,
    sceneId: kOwnScene.id,
    parentId,
    canInclude: ({ id }) => id !== kOwnScene.id && id !== HOUSE.id,
    toLocal: () => at(-1)
  });
  for (const added of [...pasted.templates, ...pasted.subtrees]) {
    assert.ok(tree.canAdd(added));
    tree.apply({ action: "node-added", nodes: added });
  }

  return pasted;
}

function asActor(
  node: SceneNodeJSON | undefined
): ScenePlainActorJSON {
  assert.ok(node !== undefined && node.kind !== "folder" && node.kind !== "template");

  return node;
}

describe("CopiedNodes", () => {
  test("pastes the topmost nodes in tree order, with fresh ids and links between them", () => {
    const source = loadedTree([
      actor("door", { components: [component("hinge")] }),
      actor("lever", {
        components: [{
          ...component("handle"),
          connections: [{ ...CONNECTION, id: "pull", target: "hinge" }],
          bindings: { frame: { actor: "door" } }
        }]
      }),
      actor("knob", { parentId: "lever" })
    ]);
    const tree = loadedTree([]);

    const { subtrees, lostLinks } = paste(carried(source, "knob", "lever", "door"), tree);

    const [[door], [lever, knob]] = subtrees;
    const [handle] = asActor(lever).components;
    assert.deepEqual(subtrees.flat().map(({ name }) => name), ["door", "lever", "knob"]);
    assert.ok(![door, lever, knob].some(({ id }) => source.has(id)));
    assert.equal(knob.parentId, lever.id);
    assert.equal(handle.connections?.[0].id, "pull");
    assert.deepEqual(handle.connections, [
      { ...CONNECTION, id: "pull", target: asActor(door).components[0].id }
    ]);
    assert.deepEqual(handle.bindings, { frame: { actor: door.id } });
    assert.equal(lostLinks, 0);
  });

  test("keeps the links the destination resolves and counts the ones it drops", () => {
    const nodes = [
      actor("sea", { components: [component("bed")] }),
      actor("boat", {
        prefab: LIBRARY,
        overrides: {
          components: {
            hull: {
              bindings: { bed: bind("bed"), none: null },
              connections: { sink: { signal: "hit", actor: "sea", action: "hide" }, off: null }
            }
          }
        }
      }),
      actor("buoy", {
        components: [{
          ...component("float"),
          connections: [{ ...CONNECTION, id: "ring", target: "boat/bell" }],
          bindings: { bed: bind("bed") }
        }]
      })
    ];
    const copied = carried(loadedTree(nodes), "boat", "buoy");

    assert.equal(paste(copied, loadedTree(nodes)).lostLinks, 0);

    const { subtrees: [[boat], [buoy]], lostLinks } = paste(copied, loadedTree([]));
    assert.equal(lostLinks, 3);
    assert.deepEqual(asActor(boat).overrides, {
      components: { hull: { bindings: { none: null }, connections: { off: null } } }
    });
    assert.deepEqual(asActor(buoy).components[0].bindings, {});
    assert.deepEqual(asActor(buoy).components[0].connections, [
      { ...CONNECTION, id: "ring", target: `${boat.id}/bell` }
    ]);
  });

  test("drops links that would cross from a template to the scene", () => {
    const tree = loadedTree([
      actor("sun"),
      actor("lamp", { components: [{ ...component("glow"), bindings: { at: { actor: "sun" } } }] }),
      template("T")
    ]);

    assert.equal(paste(carried(tree, "lamp"), tree, "T").lostLinks, 1);
  });

  test("moves the actors of a nested copy to the world, then under the new parent", () => {
    const source = loadedTree([
      actor("rig", { components: [component("mount")] }),
      actor("hat", { parentId: "rig", anchor: { component: "mount", key: "top" } }),
      actor("pin", { parentId: "hat", transform: at(1) }),
      folder("group", { parentId: "rig" }),
      actor("cup", { parentId: "group" }),
      actor("free", { transform: at(3) })
    ]);
    const copied = carried(source, "hat", "group", "free");

    const world = paste(copied, loadedTree([])).subtrees.flat();
    assert.deepEqual(
      world.filter((node) => node.kind !== "folder").map((node) => [node.name, asActor(node).transform]),
      [["hat", at(9)], ["pin", at(1)], ["cup", at(9)], ["free", at(3)]]
    );
    assert.equal(asActor(world[0]).anchor, undefined);

    const nested = paste(copied, loadedTree([actor("base"), folder("F", { parentId: "base" })]), "F")
      .subtrees;
    assert.deepEqual(nested.map(([root]) => root.parentId), ["F", "F", "F"]);
    assert.deepEqual(
      nested.flat().filter((node) => node.kind !== "folder").map((node) => asActor(node).transform),
      [at(-1), at(1), at(-1), at(-1)]
    );
  });

  test("numbers only the names the new siblings already use", () => {
    const tree = loadedTree([actor("box"), actor("box 2", { name: "box (1)" })]);
    const source = loadedTree([actor("box"), actor("lid"), actor("twin", { name: "box" })]);
    const copied = carried(source, "box", "lid", "twin");

    assert.deepEqual(
      paste(copied, tree).subtrees.map(([{ name }]) => name),
      ["box (2)", "lid", "box (3)"]
    );
  });

  test("brings the local templates its instances use once, under their own ids", () => {
    const source = loadedTree([
      template("lamp"),
      actor("bulb", { parentId: "lamp", template: { id: "glass" } }),
      template("glass", { components: [component("shine")] }),
      template("unused"),
      actor("L", {
        template: { id: "lamp" },
        overrides: { actors: { bulb: { visible: false } } }
      })
    ]);
    const copied = carried(source, "L");
    const tree = loadedTree([]);

    const first = paste(copied, tree);
    assert.deepEqual(first.templates.map(ids), [["lamp", "bulb"], ["glass"]]);
    const instance = asActor(first.subtrees[0][0]);
    assert.deepEqual([instance.template, instance.overrides], [
      { id: "lamp" },
      { actors: { bulb: { visible: false } } }
    ]);

    const second = paste(copied, tree);
    assert.deepEqual(second.templates, []);
    assert.notEqual(second.subtrees[0][0].id, instance.id);
  });

  test("skips the instances that would hold the scene or the template they land in", () => {
    const source = loadedTree([
      template("T"),
      folder("F"),
      actor("house", { parentId: "F", prefab: HOUSE }),
      actor("tree", { parentId: "F", prefab: LIBRARY }),
      actor("rock", { parentId: "F", template: { id: "stone", scene: kOwnScene } }),
      actor("t", { template: { id: "T" } }),
      actor("child", { parentId: "t" })
    ]);
    const copied = carried(source, "F", "t");

    const pasted = paste(copied, loadedTree([template("T")]), "T");

    assert.equal(pasted.skippedInstances, 2);
    assert.deepEqual(pasted.subtrees.map((nodes) => nodes.map(({ name }) => name)), [["F", "tree", "rock"]]);
    assert.deepEqual(asActor(pasted.subtrees[0][2]).template, { id: "stone" });
  });

  test("leaves out the templates that only skipped instances use", () => {
    const source = loadedTree([
      template("T"),
      template("X"),
      actor("t", { template: { id: "T" } }),
      actor("x", { parentId: "t", template: { id: "X" } })
    ]);

    const pasted = paste(carried(source, "t"), loadedTree([template("T")]), "T");

    assert.deepEqual([pasted.templates, pasted.subtrees, pasted.skippedInstances], [[], [], 1]);
  });

  test("copies nothing from a template root or an unknown id", () => {
    const tree = loadedTree([template("T"), actor("in", { parentId: "T" })]);

    assert.equal(CopiedNodes.from(tree, ["T", "gone"], () => at(0)), null);
    assert.equal(paste(carried(tree, "T", "in"), loadedTree([])).subtrees.length, 1);
  });
});

describe("decodeSceneTransfer", () => {
  test("rejects text that holds no valid copy", () => {
    const kind = "jolly-pixel/scene-nodes";
    for (const text of [
      "",
      "hello",
      "null",
      "{}",
      JSON.stringify({ kind: "jolly-pixel/voxel-model-materials", materials: [] }),
      JSON.stringify({ kind, nodes: [] }),
      JSON.stringify({ kind, nodes: [{ id: "A" }] }),
      JSON.stringify({ kind, nodes: [actor("A"), actor("A")] }),
      JSON.stringify({ kind, nodes: [actor("A", { parentId: "gone" })] })
    ]) {
      assert.equal(decodeSceneTransfer(text), null, text);
    }
  });
});
