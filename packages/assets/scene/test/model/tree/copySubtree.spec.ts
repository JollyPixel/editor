// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { isSceneActor } from "#src/index.ts";
import {
  actor,
  ANCHOR,
  bind,
  CONNECTION,
  HOUSE,
  loadedTree
} from "../../helpers/scene.ts";

describe("SceneTree.copySubtree", () => {
  test("renews every id, and points links inside the copy at the copies", () => {
    const tree = loadedTree();

    const copies = tree.copySubtree("A");
    const [a, b, h, e, p] = copies;
    assert.ok(isSceneActor(a) && isSceneActor(e) && isSceneActor(p));
    const [light, mesh] = a.components;
    const [toggle] = e.components;

    assert.ok([...copies, ...a.components, toggle].every(
      ({ id }) => !tree.has(id) && tree.componentOwner(id) === undefined
    ));
    assert.deepEqual(copies.map(({ name }) => name), ["A (1)", "B", "H", "E", "P"]);
    assert.deepEqual(copies.map(({ parentId }) => parentId), [null, a.id, a.id, h.id, a.id]);
    assert.equal(b.kind, undefined);
    assert.deepEqual(light, { ...tree.component("light"), id: light.id });
    assert.deepEqual(toggle.connections, [
      { ...CONNECTION, id: "inner", target: light.id },
      { ...CONNECTION, id: "outer", target: "bark" }
    ]);
    assert.deepEqual(toggle.bindings, {
      banks: bind(mesh.id),
      foam: bind("bark"),
      shore: bind(`${p.id}/room/yard`),
      none: null,
      near: { actor: b.id },
      inner: { actor: `${p.id}/room` },
      far: { actor: "T" },
      whole: { component: mesh.id }
    });
    assert.deepEqual(p.anchor, { ...ANCHOR, component: mesh.id });
    assert.deepEqual(p.overrides, {
      actors: { door: { name: "Old door" } },
      components: { pool: { data: { depth: 2 }, bindings: { banks: bind(mesh.id) } } }
    });

    const [root, trunk] = tree.copySubtree("T");
    assert.deepEqual([root.kind, trunk.parentId], ["template", root.id]);
    assert.notEqual(root.id, "T");
  });

  test("points the connections of a copied instance at the copies", () => {
    const signal = { script: { id: "signals", kind: "script" }, name: "alarm" };
    const tree = loadedTree([
      actor("A"),
      actor("P", {
        parentId: "A",
        prefab: HOUSE,
        overrides: {
          components: {
            lever: {
              connections: {
                hide: { signal: "pulled", actor: "A", action: "hide" },
                open: { signal: "pulled", target: "P/door", method: "open" },
                alarm: { signal: "pulled", emit: signal },
                inherited: null
              }
            }
          }
        }
      })
    ]);

    const [a, p] = tree.copySubtree("A");
    assert.ok(isSceneActor(p));
    assert.deepEqual(p.overrides?.components?.lever.connections, {
      hide: { signal: "pulled", actor: a.id, action: "hide" },
      open: { signal: "pulled", target: `${p.id}/door`, method: "open" },
      alarm: { signal: "pulled", emit: signal },
      inherited: null
    });
  });

  test("numbers a copy after its source, skipping names its siblings use", () => {
    const tree = loadedTree([
      actor("A", { name: "Box" }),
      actor("B", { name: "Box (1)" }),
      actor("C", { name: "Box (2)", parentId: "A" }),
      actor("D", { name: "Lid (4)" })
    ]);

    assert.deepEqual(["A", "D"].map((id) => tree.copySubtree(id)[0].name), ["Box (2)", "Lid (5)"]);
    assert.deepEqual(tree.copySubtree("missing"), []);
  });
});
