// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { ComponentDefinition } from "../../../src/systems/scene/file/index.ts";
import {
  createInstance,
  TAG_DEFINITION,
  TagComponent
} from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";

// CONSTANTS
const kMoving: ComponentDefinition<string, TagComponent> = {
  ...TAG_DEFINITION,
  type: "Moving",
  previewable: true,
  create: (actor, label, context) => (context.preview ?
    actor.addComponentAndGet(TagComponent, { label, context }) :
    null)
};

function createPreviewInstance(
  previewed: Set<string>,
  mode: "edit" | "play" = "edit"
) {
  const { instance } = createInstance(mode, {
    definitions: [kMoving],
    previewing: (actorId) => previewed.has(actorId)
  });
  instance.add([
    createActorFile("platform", {
      components: [
        createComponentFile("move", "Moving"),
        createComponentFile("tag", "Tag")
      ]
    }),
    createActorFile("door", {
      components: [createComponentFile("open", "Moving")]
    })
  ]);

  return instance;
}

describe("Systems.SceneInstance preview", () => {
  test("builds components for the editor preview of the actors it previews only", () => {
    const instance = createPreviewInstance(new Set(["platform"]));

    assert.ok(instance.component("move") instanceof TagComponent);
    assert.strictEqual(instance.component("open"), null);
    assert.strictEqual(
      (instance.component("tag") as TagComponent).componentContext.preview,
      true
    );
    assert.deepEqual([...instance.previewedComponents()].map(({ id }) => id), ["move"]);
    assert.deepEqual(
      [...instance.components()].map(({ id, preview }) => [id, preview]),
      [["tag", false], ["move", true]]
    );
  });

  test("builds an actor's previewed components after its other components", () => {
    const instance = createPreviewInstance(new Set(["platform"]));

    assert.deepEqual(
      [...instance.actor("platform")?.components ?? []],
      [instance.component("tag"), instance.component("move")]
    );
  });

  test("restarts an actor's previewed components when another of its components is rebuilt", () => {
    const instance = createPreviewInstance(new Set(["platform"]));
    const moving = instance.component("move");

    instance.rebuildComponent("platform", createComponentFile("tag", "Tag"));

    assert.ok(instance.component("move") instanceof TagComponent);
    assert.notStrictEqual(instance.component("move"), moving);
    assert.strictEqual(moving?.status, "destroyed");
    assert.strictEqual(
      [...instance.actor("platform")?.components ?? []].at(-1),
      instance.component("move")
    );
  });

  test("never previews a scene built for play", () => {
    const instance = createPreviewInstance(new Set(["platform"]), "play");

    assert.strictEqual(instance.component("move"), null);
    assert.strictEqual(
      (instance.component("tag") as TagComponent).componentContext.preview,
      false
    );
  });

  test("rebuilds the previewable components of the given actors only", () => {
    const previewed = new Set<string>();
    const instance = createPreviewInstance(previewed);
    const tag = instance.component("tag");

    previewed.add("platform");
    previewed.add("door");
    instance.refreshPreview(["platform"]);

    assert.ok(instance.component("move") instanceof TagComponent);
    assert.strictEqual(instance.component("open"), null);
    assert.strictEqual(instance.component("tag"), tag);

    instance.refreshPreview(["platform", "door"]);
    assert.ok(instance.component("open") instanceof TagComponent);
  });

  test("stops the preview of an actor it no longer previews", () => {
    const previewed = new Set(["platform"]);
    const instance = createPreviewInstance(previewed);
    const moving = instance.component("move");

    previewed.clear();
    instance.refreshPreview(["platform"]);

    assert.strictEqual(instance.component("move"), null);
    assert.strictEqual(moving?.status, "destroyed");
    assert.deepEqual([...instance.previewedComponents()], []);
  });

  test("lists the ids of the actors it built", () => {
    const instance = createPreviewInstance(new Set());

    assert.deepEqual([...instance.actorIds()], ["platform", "door"]);
  });
});
