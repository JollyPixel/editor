// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { RenderHints } from "../../../src/actor/RenderHints.ts";
import {
  sceneTemplates,
  type SceneActorFile
} from "../../../src/systems/scene/file/index.ts";
import { createInstance } from "../../helpers/scene/sceneInstance.ts";
import { createActorFile } from "../../helpers/scene/sceneFile.ts";

function hints(
  render: RenderHints
): [boolean, boolean] {
  return [render.static, render.batch];
}

function templateInstance(
  id: string,
  templateId: string,
  options: Partial<SceneActorFile> = {}
): SceneActorFile {
  return createActorFile(id, {
    template: { id: templateId },
    ...options
  });
}

describe("RenderHints", () => {
  test("keeps the fields a file leaves out", () => {
    const parent = RenderHints.NONE.inherit({ static: true });

    assert.deepEqual(hints(parent.inherit({ batch: true })), [true, true]);
    assert.deepEqual(hints(parent.inherit({ static: false })), [false, false]);
    assert.strictEqual(parent.inherit(undefined), parent);
    assert.strictEqual(parent.inherit({ static: true }), parent);
  });
});

describe("Systems.SceneInstance render hints", () => {
  test("gives an actor its file hints over the ones of its parent", () => {
    const { instance } = createInstance("play");

    instance.add([
      createActorFile("level", { render: { static: true } }),
      createActorFile("crate", { parentId: "level", render: { batch: true } }),
      createActorFile("door", { parentId: "level", render: { static: false } }),
      createActorFile("free")
    ]);

    assert.deepEqual(hints(instance.actor("level")!.render), [true, false]);
    assert.deepEqual(hints(instance.actor("crate")!.render), [true, true]);
    assert.deepEqual(hints(instance.actor("door")!.render), [false, false]);
    assert.strictEqual(instance.actor("free")!.render, RenderHints.NONE);
  });

  test("puts the template hints over those of the instance, down to its actors", () => {
    const templates = sceneTemplates({
      templates: [{
        id: "pine",
        name: "pine",
        components: [],
        actors: [createActorFile("trunk")],
        render: { static: false, batch: true }
      }]
    });
    const { instance } = createInstance("play", { templates });

    instance.add([
      templateInstance("tree", "pine", { render: { static: true } })
    ]);

    assert.deepEqual(hints(instance.actor("tree")!.render), [false, true]);
    assert.deepEqual(hints(instance.actor("tree/trunk")!.render), [false, true]);
  });

  test("ignores hints while editing", () => {
    const { instance } = createInstance("edit");

    instance.add([
      createActorFile("level", { render: { static: true, batch: true } })
    ]);

    assert.strictEqual(instance.actor("level")!.render, RenderHints.NONE);
  });
});
