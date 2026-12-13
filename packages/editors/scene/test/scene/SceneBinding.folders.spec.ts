// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { createProbeBinding } from "../helpers/probeComponents.ts";

function foldedScene() {
  const document = new SceneDocument();
  const rootId = document.addActor({ name: "Root" });
  assert.ok(rootId !== null);
  const folderId = document.addFolder({ name: "Props", parentId: rootId });
  assert.ok(folderId !== null);
  const nestedId = document.addFolder({ name: "Rocks", parentId: folderId });
  assert.ok(nestedId !== null);
  const rockId = document.addActor({ name: "Rock", parentId: nestedId });
  assert.ok(rockId !== null);

  return {
    document,
    rootId,
    folderId,
    nestedId,
    rockId
  };
}

describe("SceneBinding folders", () => {
  test("builds the actors of a folder under the actor holding it, with no actor for the folder", () => {
    const { document, rootId, folderId, rockId } = foldedScene();

    const { binding } = createProbeBinding(document);

    assert.strictEqual(binding.actor(folderId), null);
    const actor = binding.actor(rockId);
    assert.ok(actor);
    assert.strictEqual(actor.parent, binding.actor(rootId));
  });

  test("hides the actors of a hidden folder in the editor and keeps them visible in the document", () => {
    const { document, folderId, rockId } = foldedScene();
    const { binding } = createProbeBinding(document);

    document.changeVisibility(folderId, false);

    const actor = binding.actor(rockId);
    assert.ok(actor);
    assert.equal(actor.transform.visible, false);
    const actorView = document.tree.actor(rockId);
    assert.ok(actorView);
    assert.equal(actorView.visible, true);

    document.changeVisibility(folderId, true);

    assert.equal(binding.actor(rockId)?.transform.visible, true);
  });

  test("moves the actors of a folder with it and drops them with it", () => {
    const { document, nestedId, rockId } = foldedScene();
    const otherId = document.addActor({ name: "Other" });
    assert.ok(otherId !== null);
    const { binding } = createProbeBinding(document);

    document.moveFolder(nestedId, otherId);

    const actor = binding.actor(rockId);
    assert.ok(actor);
    assert.strictEqual(actor.parent, binding.actor(otherId));

    document.remove(nestedId);

    assert.strictEqual(binding.actor(rockId), null);
  });
});
