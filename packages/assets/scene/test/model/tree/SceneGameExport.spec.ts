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
  loadedTree,
  template as templateNode
} from "../../helpers/scene.ts";
import { templatedActors } from "../../helpers/templates.ts";

describe("SceneGameExport", () => {
  test("keeps template content out of the actors and lists it as templates", () => {
    const game = new SceneGameExport(loadedTree(templatedActors()));

    assert.deepEqual(game.actors().map(({ id }) => id), ["A", "I", "R"]);
    assert.equal(game.actor("trunk"), undefined);
    assert.deepEqual(game.template("T"), {
      id: "T",
      name: "T",
      components: [component("T-light")],
      actors: [
        actor("trunk", { components: [component("bark")] }),
        actor("cone", { parentId: "trunk" })
      ]
    });
  });

  test("builds the template as a plain actor at the origin when editing it", () => {
    const game = new SceneGameExport(loadedTree([
      templateNode("T", {
        exported: true,
        components: [component("T-light")]
      }),
      actor("trunk", { parentId: "T" })
    ]));

    assert.deepEqual(game.templateActor("T"), actor("T", {
      components: [component("T-light")]
    }));
    assert.equal(game.templateActor("trunk")?.parentId, "T");
    assert.equal(game.templateActor("A"), undefined);
  });
});
