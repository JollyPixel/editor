// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SceneGameExport } from "#src/index.ts";
import { sceneCommandSpec } from "#src/model/command/sceneCommands.ts";
import {
  actor,
  folder,
  loadedTree,
  template
} from "../../helpers/scene.ts";

describe("SceneTree render hints", () => {
  test("sets the hints of a folder, then clears them with an empty object", () => {
    const tree = loadedTree([folder("F")]);

    tree.apply({ action: "node-render-changed", id: "F", render: { static: true } });
    assert.deepEqual(tree.folder("F")?.render, { static: true });

    tree.apply({ action: "node-render-changed", id: "F", render: {} });
    const folderF = tree.folder("F");
    assert.ok(folderF);
    assert.equal("render" in folderF, false);
  });

  test("inverts to the hints the node had before", () => {
    const tree = loadedTree([template("T", { render: { batch: true } })]);
    const command = {
      action: "node-render-changed",
      id: "T",
      render: { static: true }
    } as const;

    const [inverse] = sceneCommandSpec(command).invert(tree, command);
    tree.apply(command);
    tree.apply(inverse);

    assert.deepEqual(tree.template("T")?.render, { batch: true });
  });

  test("refuses a node that does not exist", () => {
    const tree = loadedTree([actor("A")]);

    assert.equal(tree.accepts({ action: "node-render-changed", id: "missing", render: {} }), false);
  });
});

describe("SceneTree.renderHints", () => {
  test("resolves the parent actor, then the actor over its folders, then its template", () => {
    const tree = loadedTree([
      template("T", { render: { batch: true } }),
      actor("root", { render: { static: true } }),
      folder("props", { parentId: "root", render: { batch: false } }),
      actor("crate", { parentId: "props" }),
      actor("tree", { parentId: "props", render: { static: false }, template: { id: "T" } })
    ]);

    assert.deepEqual({ ...tree.renderHints("crate") }, { static: true, batch: false });
    assert.deepEqual({ ...tree.renderHints("tree") }, { static: false, batch: true });
    assert.deepEqual({ ...tree.renderHints("props") }, { static: true, batch: false });
  });
});

describe("SceneGameExport render hints", () => {
  test("gives each actor the hints of its folders, the nearest one first", () => {
    const game = new SceneGameExport(loadedTree([
      folder("level", { render: { static: true, batch: false } }),
      folder("props", { parentId: "level", render: { batch: true } }),
      actor("crate", { parentId: "props" }),
      actor("lid", { parentId: "crate" }),
      actor("door", { parentId: "level", render: { static: false } }),
      actor("free")
    ]));

    assert.deepEqual(game.actor("crate")?.render, { static: true, batch: true });
    assert.equal(game.actor("lid")?.render, undefined);
    assert.deepEqual(game.actor("door")?.render, { static: false, batch: false });
    const freeActor = game.actor("free");
    assert.ok(freeActor);
    assert.equal("render" in freeActor, false);
  });

  test("writes the hints of a template on the template, not on its actor", () => {
    const game = new SceneGameExport(loadedTree([
      template("T", { render: { batch: true } }),
      actor("trunk", { parentId: "T" })
    ]));

    assert.deepEqual(game.template("T")?.render, { batch: true });
    assert.equal(game.templateActor("T")?.render, undefined);
  });
});
