// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TemplateIsolation } from "#src/state/TemplateIsolation.ts";
import { lampLevel } from "../helpers/levels.ts";

test("TemplateIsolation enters a template only, leaves a removed one, and reports each change once", () => {
  const document = lampLevel();
  document.addTemplate({ id: "crate", name: "Crate" });
  const isolation = new TemplateIsolation(document);
  const changes: (string | null)[] = [];
  isolation.subscribe("change", (id) => changes.push(id));

  assert.deepEqual(["lamp-1", "lamp", "lamp"].map((id) => isolation.enter(id)), [false, true, true]);
  isolation.exit();
  isolation.exit();
  assert.deepEqual(changes, ["lamp", null]);

  isolation.enter("lamp");
  document.remove("crate");
  assert.strictEqual(isolation.templateId, "lamp");
  document.remove("lamp");
  assert.strictEqual(isolation.templateId, null);

  document.load({ environment: null, nodes: [] });
  document.addTemplate({ id: "pine", name: "Pine" });
  isolation.enter("pine");
  isolation.dispose();
  document.remove("pine");
  assert.deepEqual(changes, ["lamp", null, "lamp", null, "pine"]);
});
