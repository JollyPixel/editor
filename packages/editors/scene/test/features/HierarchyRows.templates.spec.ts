// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  HierarchyRows,
  TEMPLATE_ICON
} from "../../src/features/hierarchy/HierarchyRows.ts";
import { readRows } from "../helpers/hierarchy/hierarchyRows.ts";
import { createProbeBinding } from "../helpers/probeComponents.ts";

function lampLevel() {
  const document = new SceneDocument();
  const templateId = document.addTemplate({
    name: "Lamp",
    components: [{ id: "glow", type: "Patched", data: {}, assets: {} }]
  });
  assert.ok(templateId !== null);
  const bulbId = document.addActor({ name: "Bulb", parentId: templateId });
  assert.ok(bulbId !== null);
  const instanceId = document.addActor({ name: "Lamp 1", template: { id: templateId } });
  assert.ok(instanceId !== null);
  const { binding } = createProbeBinding(document);

  return { document, templateId, bulbId, instanceId, binding };
}

describe("HierarchyRows templates", () => {
  test("hides templates from the scene and shows an instance's template content as inner rows", () => {
    const { document, bulbId, instanceId, binding } = lampLevel();

    const rows = readRows(document.tree, binding);

    const [instance] = rows.roots;
    assert.strictEqual(rows.roots.length, 1);
    assert.deepEqual([instance.id, instance.icon], [instanceId, TEMPLATE_ICON]);
    assert.deepEqual(instance.children?.map(({ id, label }) => [id, label]), [
      [HierarchyRows.componentRowId(`${instanceId}/glow`), "Patched"],
      [`${instanceId}/${bulbId}`, "Bulb"]
    ]);
  });

  test("shows only the edited template's own rows while it is isolated", () => {
    const { document, templateId, bulbId, binding } = lampLevel();

    const rows = readRows(document.tree, binding, { scope: templateId });

    const [template] = rows.roots;
    assert.deepEqual(rows.roots.map(({ id }) => id), [templateId]);
    assert.deepEqual(template.children?.map(({ id }) => id), [HierarchyRows.componentRowId("glow"), bulbId]);
  });

  test("warns on an instance whose template is gone", () => {
    const { document, binding } = lampLevel();
    document.addActor({ name: "Orphan", template: { id: "gone" } });

    const rows = readRows(document.tree, binding, {
      templates: { status: ({ id }) => (id === "gone" ? "missing" : "found") }
    });

    assert.deepEqual(rows.roots.map(({ warning }) => warning === undefined), [true, false]);
  });
});
