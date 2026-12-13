// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { TemplateIsolation } from "../../src/state/TemplateIsolation.ts";

describe("TemplateIsolation", () => {
  test("enters a template only, and reports each change once", () => {
    const document = new SceneDocument();
    const actorId = document.addActor({ name: "Rock" });
    assert.ok(actorId !== null);
    const templateId = document.addTemplate({ name: "Crate" });
    assert.ok(templateId !== null);
    const isolation = new TemplateIsolation(document);
    const changes: (string | null)[] = [];
    isolation.subscribe("change", (id) => changes.push(id));

    assert.strictEqual(isolation.enter(actorId), false);
    assert.strictEqual(isolation.enter(templateId), true);
    assert.strictEqual(isolation.enter(templateId), true);
    isolation.exit();
    isolation.exit();

    assert.deepEqual(changes, [templateId, null]);
  });

  test("leaves a template that is removed", () => {
    const document = new SceneDocument();
    const templateId = document.addTemplate({ name: "Crate" });
    assert.ok(templateId !== null);
    const isolation = new TemplateIsolation(document);
    isolation.enter(templateId);

    document.remove(templateId);

    assert.strictEqual(isolation.templateId, null);
  });
});
