// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout as settle } from "node:timers/promises";

// Import Third-party Dependencies
import type {
  Search,
  Tree
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import "#src/features/hierarchy/HierarchyPanel.ts";
import { mapLevel } from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

async function searchHierarchy(
  text: string
) {
  const { document: level, selection, editing } = createSceneEditing(mapLevel());
  level.addActor({ id: "coin", name: "Coin" });
  const panel = document.createElement("jolly-scene-hierarchy");
  document.body.append(panel);
  panel.attach(editing);
  await panel.updateComplete;
  const search = panel.renderRoot.querySelector<Search>("jolly-search");
  const tree = panel.renderRoot.querySelector<Tree>("jolly-tree");
  assert.ok(search && tree);
  await tree.updateComplete;
  await search.open();
  const input = search.renderRoot.querySelector("input");
  assert.ok(input);
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await panel.updateComplete;
  await tree.updateComplete;

  return { selection, panel, search, tree };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("HierarchyPanel search", () => {
  test("filters the tree until a row it hides is selected elsewhere", async() => {
    const { selection, tree, search } = await searchHierarchy("coin");
    assert.deepEqual(["island", "coin"].map((id) => tree.filtersOut(id)), [true, false]);

    selection.select(["coin"]);
    await settle(0);
    assert.strictEqual(search.value, "coin");

    selection.select(["island"]);
    await settle(0);
    assert.strictEqual(search.value, "");
    assert.strictEqual(tree.filtersOut("island"), false);
  });

  test("focuses the search bar on Ctrl+F", async() => {
    const { panel, search } = await searchHierarchy("");
    search.shadowRoot?.querySelector("input")?.blur();

    const event = new KeyboardEvent("keydown", {
      key: "f",
      ctrlKey: true,
      bubbles: true,
      cancelable: true
    });
    panel.dispatchEvent(event);
    await search.updateComplete;

    assert.strictEqual(event.defaultPrevented, true);
    assert.strictEqual(search.shadowRoot?.activeElement?.tagName, "INPUT");
  });
});
