// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isSceneActor,
  SceneTransform
} from "#src/index.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  added,
  ANCHOR,
  at,
  bind,
  component,
  COOKIE,
  DUSK,
  folder,
  ids,
  LIBRARY,
  loadedTree,
  moved,
  template
} from "../../helpers/scene.ts";

describe("SceneTree.apply", () => {
  test("writes what each command names, and leaves no field for a default", () => {
    const tree = loadedTree();
    const scale = { x: 2, y: 2, z: 2 };
    const [light] = tree.actor("A")?.components ?? [];
    const cases: [SceneCommand, read: () => unknown, expected: unknown][] = [
      [{ action: "node-renamed", id: "F", name: "Props" }, () => tree.node("F")?.name, "Props"],
      [{ action: "node-visibility", id: "B", visible: false }, () => tree.node("B")?.visible, false],
      [{ action: "actor-layers-changed", id: "B", layers: 0b110 }, () => tree.actor("B")?.layers, 0b110],
      [
        { action: "actor-layers-changed", id: "B", layers: 1 },
        () => tree.actor("B"),
        actor("B", { parentId: "A", visible: false })
      ],
      [
        { action: "node-render-changed", id: "H", render: { static: true } },
        () => tree.node("H")?.render,
        { static: true }
      ],
      [
        { action: "node-render-changed", id: "H", render: {} },
        () => tree.node("H"),
        folder("H", { parentId: "A" })
      ],
      [{ action: "template-exported", id: "U", exported: true }, () => tree.template("U")?.exported, true],
      [{ action: "template-exported", id: "U", exported: false }, () => tree.template("U"), template("U")],
      [{ action: "node-lock-changed", id: "U", locked: true }, () => tree.template("U")?.locked, true],
      [{ action: "node-lock-changed", id: "U", locked: false }, () => tree.template("U"), template("U")],
      [
        { action: "actor-transformed", id: "C", transform: { scale } },
        () => tree.actor("C")?.transform,
        SceneTransform.create({ scale })
      ],
      [{ action: "environment-changed", environment: DUSK }, () => tree.environment, DUSK],
      [
        { action: "component-bindings-changed", id: "switch", bindings: { banks: null } },
        () => tree.component("switch")?.bindings,
        {
          foam: bind("bark"),
          shore: bind("P/room/yard"),
          near: { actor: "B" },
          inner: { actor: "P/room" },
          far: { actor: "T" },
          whole: { component: "mesh" }
        }
      ],
      [
        { action: "component-bindings-changed", id: "light", bindings: { foam: null } },
        () => tree.component("light"),
        light
      ],
      [
        { action: "component-changed", id: "light", data: { shadow: { bias: 1 } }, unset: ["color"] },
        () => tree.component("light")?.data,
        { intensity: 1, shadow: { bias: 1 } }
      ],
      [
        { action: "component-assets-changed", id: "light", assets: { map: COOKIE } },
        () => tree.component("light")?.assets,
        { cookie: null, map: COOKIE }
      ],
      [
        { action: "component-moved", actorId: "A", id: "mesh", beforeId: "light" },
        () => ids(tree.actor("A")?.components ?? []),
        ["mesh", "light"]
      ]
    ];

    for (const [command, read, expected] of cases) {
      tree.apply(command);
      assert.deepEqual(read(), expected, JSON.stringify(command));
    }
  });

  test("adds, moves and removes subtrees in tree order, and frees their component ids", () => {
    const tree = loadedTree([
      actor("A", { components: [component("light")] }),
      actor("B", { parentId: "A" }),
      folder("F"),
      actor("C", { parentId: "F" })
    ]);

    tree.apply({
      ...added(actor("D", { parentId: "A" }), actor("E", { parentId: "D", components: [component("e")] })),
      beforeId: "B"
    });
    assert.deepEqual([...tree.nodeIds()], ["A", "D", "E", "B", "F", "C"]);
    assert.equal(tree.componentOwner("e"), "E");

    tree.apply({ ...moved("C", "A"), transform: at(3), anchor: ANCHOR, beforeId: "B" });
    assert.deepEqual([...tree.nodeIds()], ["A", "D", "E", "C", "B", "F"]);
    assert.deepEqual(tree.actor("C"), actor("C", { parentId: "A", transform: at(3), anchor: ANCHOR }));

    tree.apply(moved("C", "F"));
    assert.deepEqual(tree.actor("C"), actor("C", { parentId: "F" }));

    tree.apply({ action: "node-moved", id: "F", parentId: "B", transforms: [{ id: "C", transform: at(4) }] });
    assert.deepEqual([tree.node("F")?.parentId, tree.actor("C")?.transform], ["B", at(4)]);

    tree.apply({ action: "node-removed", id: "A" });
    assert.equal(tree.size, 0);
    assert.equal(tree.componentOwner("light"), undefined);
  });

  test("merges overrides, and drops what nothing overrides any more", () => {
    const tree = loadedTree();
    const scale = { x: 2, y: 2, z: 2 };
    function override(command: object): void {
      tree.apply({ action: "actor-overridden", id: "I", path: "trunk", ...command } as SceneCommand);
    }

    override({ set: { name: "Stem" } });
    override({ set: { transform: { scale } } });
    override({ action: "component-overridden", path: "bark", set: { data: { rough: 1 } } });
    assert.deepEqual(tree.actor("I")?.overrides, {
      actors: { trunk: { name: "Stem", transform: { scale } } },
      components: { bark: { data: { rough: 1 } } }
    });

    override({ unset: ["name", "scale"] });
    override({ action: "component-overridden", path: "bark", unset: { data: ["rough"] } });
    assert.deepEqual(tree.actor("I"), actor("I", { template: { id: "T" } }));
  });
});

describe("SceneTree", () => {
  test("drops a before id that no longer names a sibling when placing a command", () => {
    const tree = loadedTree();
    const kept = { ...added(actor("N")), beforeId: "C" };

    assert.deepEqual(tree.placeable({ ...kept, beforeId: "B" }), added(actor("N")));
    assert.deepEqual(tree.placeable(kept), kept);
  });

  test("resolves ancestors and children, looking through folders for actors", () => {
    const tree = loadedTree();

    assert.deepEqual(["E", "A", "missing"].map((id) => [...tree.ancestorIds(id)]), [["H", "A"], [], []]);
    assert.deepEqual(["D", "E", "B"].map((id) => tree.actorParentId(id)), [null, "A", "A"]);
    assert.deepEqual([null, "E", "H", "G"].map((id) => tree.nearestActor(id)), [null, "E", "A", null]);
    assert.deepEqual(["F", "A"].map((id) => ids(tree.childActors(id))), [["D"], ["B", "E", "P"]]);
    assert.deepEqual(ids(tree.childActors(null)), ["A", "C", "D", "T", "U", "I", "R"]);
    assert.deepEqual(tree.topmostIds(["E", "C", "missing", "A"]), ["A", "C"]);
    assert.deepEqual(tree.topmostIds(["E", "H"]), ["H"]);
  });

  test("tells template content from the scene around it", () => {
    const tree = loadedTree();

    assert.deepEqual(ids(tree.templates()), ["T", "U"]);
    assert.deepEqual([tree.template("T")?.name, tree.template("A")], ["T", undefined]);
    assert.deepEqual(
      ["cone", "props", "T", "A", "missing", null].map((id) => tree.findTemplateId(id)),
      ["T", "T", "T", null, null, null]
    );
    assert.deepEqual(ids(tree.scopedNodes("T")), ["T", "trunk", "props", "cone"]);
    assert.deepEqual(ids(tree.scopedNodes("missing")), []);
    assert.deepEqual(ids(tree.scopedActors(null)), ["A", "B", "E", "P", "C", "D", "I", "R"]);
    assert.deepEqual(["T", "F", "trunk"].map((id) => tree.canTransform(id)), [false, false, true]);
  });

  test("hides and locks what a hidden or locked node holds, instance content included", () => {
    const tree = loadedTree();
    const nodes = ["F", "G", "D", "D/door", "C", "C/door", "missing"];

    assert.deepEqual(nodes.filter((id) => tree.hiddenByFolder(id)), ["D"]);
    assert.deepEqual(nodes.filter((id) => tree.isLocked(id)), ["F", "G", "D", "D/door"]);
    assert.deepEqual(nodes.filter((id) => tree.holdsLock(id)), ["F"]);
  });

  test("reaches the override paths of an instance, and its own nodes and components", () => {
    const tree = loadedTree();

    assert.deepEqual(
      ["I/trunk", "P/door", "A/door", "trunk", "bark"].map(
        (path) => [tree.reaches("actors", path), tree.reaches("components", path)]
      ),
      [[true, true], [true, true], [false, false], [true, false], [false, true]]
    );
  });

  test("resolves render hints from the parent actor, then the folders, the actor and its template", () => {
    const tree = loadedTree([
      template("T", { render: { batch: true } }),
      actor("root", { render: { static: true } }),
      folder("props", { parentId: "root", render: { batch: false } }),
      actor("crate", { parentId: "props" }),
      actor("tree", { parentId: "props", render: { static: false }, template: { id: "T" } }),
      actor("borrowed", { template: { id: "T", scene: LIBRARY } })
    ]);

    const nodes = ["crate", "tree", "props", "borrowed"];
    assert.partialDeepStrictEqual(nodes.map((id) => tree.renderHints(id)), [
      { static: true, batch: false },
      { static: false, batch: true },
      { static: true, batch: false },
      { static: false, batch: false }
    ]);
  });
});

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
    assert.deepEqual(toggle.connections?.map(({ id, target }) => [id, target]), [
      ["inner", light.id],
      ["outer", "bark"]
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
