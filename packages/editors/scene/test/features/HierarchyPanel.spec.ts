// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  Search,
  Tree
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import "../../src/features/hierarchy/HierarchyPanel.ts";
import { createHierarchy } from "../helpers/hierarchy/hierarchyController.ts";

async function mountHierarchy() {
  const fixture = createHierarchy();
  const coinId = fixture.document.addActor({ name: "Coin" });
  assert.ok(coinId !== null);
  const panel = document.createElement("jolly-scene-hierarchy");
  document.body.append(panel);
  panel.attach(fixture.editing);
  await panel.updateComplete;
  const search = panel.renderRoot.querySelector<Search>("jolly-search");
  assert.ok(search);
  const tree = panel.renderRoot.querySelector<Tree>("jolly-tree");
  assert.ok(tree);
  await tree.updateComplete;

  return {
    ...fixture,
    coinId,
    panel,
    tree,
    search,
    async type(
      text: string
    ): Promise<void> {
      await search.open();
      const input = search.renderRoot.querySelector("input");
      assert.ok(input);
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await panel.updateComplete;
      await tree.updateComplete;
    }
  };
}

function settle(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("HierarchyPanel search", () => {
  test("renders a full-width search bar, not a collapsed magnifier", async() => {
    const { search } = await mountHierarchy();

    assert.strictEqual(search.compact, false);
  });

  test("filters the tree from its search bar", async() => {
    const { mapId, coinId, tree, type } = await mountHierarchy();

    await type("coin");

    assert.strictEqual(tree.filtersOut(mapId), true);
    assert.strictEqual(tree.filtersOut(coinId), false);
  });

  test("clears a search that hides a row selected elsewhere", async() => {
    const { mapId, selection, tree, search, type } = await mountHierarchy();
    await type("coin");

    selection.select([mapId]);
    await settle();

    assert.strictEqual(search.value, "");
    assert.strictEqual(tree.filtersOut(mapId), false);
  });

  test("keeps a search that already shows the selected row", async() => {
    const { coinId, selection, search, type } = await mountHierarchy();
    await type("coin");

    selection.select([coinId]);
    await settle();

    assert.strictEqual(search.value, "coin");
  });

  test("focuses the search bar on Ctrl+F", async() => {
    const { panel, search } = await mountHierarchy();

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
