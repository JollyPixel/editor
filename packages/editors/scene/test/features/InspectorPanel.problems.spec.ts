// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import "#src/features/inspector/InspectorPanel.ts";
import { component } from "../helpers/levels.ts";
import { SCRIPTED_COMPONENTS } from "../helpers/probeComponents.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

test("a component's problem shows until its fix is applied, by an editor only", async(context) => {
  const level = new SceneDocument();
  level.addActor({
    id: "hero",
    name: "Hero",
    components: [component("logic", "Scripted", { speed: 2 }, { script: { id: "Hero", kind: "script" } })]
  });
  const { access, editing, selection } = createSceneEditing(level, {
    components: createSceneComponents(SCRIPTED_COMPONENTS),
    assets: {
      resolve: ({ id }) => id as any,
      ready: () => Promise.resolve()
    }
  });
  const inspector = document.createElement("jolly-scene-inspector");
  document.body.append(inspector);
  context.after(() => inspector.remove());
  inspector.attach(editing);
  selection.focus({ ownerId: "hero", componentId: "logic" });
  await inspector.updateComplete;
  const { renderRoot } = inspector;
  const fix = renderRoot.querySelector<Button>("jolly-button.fix");
  assert.ok(fix);
  assert.strictEqual(fix.textContent?.trim(), "Use Hero");
  assert.strictEqual(
    renderRoot.querySelector("jolly-message[tone=\"warning\"]")?.textContent?.trim(),
    "No behavior picked."
  );

  access.viewOnly();
  await inspector.updateComplete;
  assert.strictEqual(fix.disabled, true);

  access.grant("components");
  await inspector.updateComplete;
  fix.click();
  await inspector.updateComplete;
  assert.deepEqual(level.tree.component("logic")?.data, { speed: 2, behavior: "Hero" });
  assert.strictEqual(renderRoot.querySelector("jolly-message[tone=\"warning\"], .fix"), null);
});

test("a component without its asset or its package shows one warning", async(context) => {
  const level = new SceneDocument();
  level.addActor({
    id: "hero",
    name: "Hero",
    components: [
      component("logic", "Scripted", {}, { script: { id: "gone", kind: "script" } }),
      component("lost", "Unknown")
    ]
  });
  const { editing, selection } = createSceneEditing(level, {
    components: createSceneComponents(SCRIPTED_COMPONENTS)
  });
  editing.assetSlots.canLoad = () => false;
  const inspector = document.createElement("jolly-scene-inspector");
  document.body.append(inspector);
  context.after(() => inspector.remove());
  inspector.attach(editing);

  for (const [componentId, message] of [
    ["logic", /"script" asset is gone/],
    ["lost", /No package of this project/]
  ] as const) {
    selection.focus({ ownerId: "hero", componentId });
    await inspector.updateComplete;
    const messages = [...inspector.renderRoot.querySelectorAll("jolly-message")];
    assert.strictEqual(messages.length, 1);
    assert.match(messages[0].textContent ?? "", message);
  }
});
