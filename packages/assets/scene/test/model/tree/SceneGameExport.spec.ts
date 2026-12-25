// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SceneGameExport } from "#src/index.ts";
import {
  actor,
  component,
  folder,
  ids,
  loadedTree,
  template
} from "../../helpers/scene.ts";

describe("SceneGameExport", () => {
  test("lists templates apart from the actors, without folders or editor fields", () => {
    const game = new SceneGameExport(loadedTree());

    assert.deepEqual(ids(game.actors()), ["A", "B", "E", "P", "C", "D", "I", "R"]);
    assert.deepEqual([game.actor("trunk"), game.actor("missing"), game.template("A")], [
      undefined,
      undefined,
      undefined
    ]);
    assert.deepEqual(game.template("T"), {
      id: "T",
      name: "T",
      components: [component("T-light")],
      actors: [
        actor("trunk", { components: [component("bark")] }),
        actor("cone", { parentId: "trunk" })
      ]
    });
    assert.deepEqual(game.templateActor("T"), actor("T", { components: [component("T-light")] }));
    assert.equal(game.templateActor("trunk")?.parentId, "T");
    assert.equal(game.templateActor("A"), undefined);
  });

  test("gives each actor the hints of its folders, the nearest one first, and no lock", () => {
    const game = new SceneGameExport(loadedTree([
      folder("level", { render: { static: true, batch: false } }),
      folder("props", { parentId: "level", render: { batch: true } }),
      actor("crate", { parentId: "props", locked: true }),
      actor("lid", { parentId: "crate" }),
      actor("door", { parentId: "level", render: { static: false } }),
      template("T", { render: { batch: true } })
    ]));

    assert.deepEqual(game.actors(), [
      actor("crate", { render: { static: true, batch: true } }),
      actor("lid", { parentId: "crate" }),
      actor("door", { render: { static: false, batch: false } })
    ]);
    assert.deepEqual(game.template("T")?.render, { batch: true });
    assert.equal(game.templateActor("T")?.render, undefined);
  });
});
