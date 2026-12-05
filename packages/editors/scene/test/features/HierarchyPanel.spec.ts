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
import "@jolly-pixel/ui/elements/pane";

// Import Internal Dependencies
import "../../src/features/hierarchy/HierarchyPanel.ts";
import { createHierarchy } from "../helpers/hierarchy/hierarchyController.ts";

async function mountInSearchablePane() {
  const fixture = createHierarchy();
  const coinId = fixture.document.addActor({ name: "Coin" })!;
  const pane = document.createElement("jolly-pane");
  pane.searchable = true;
  const panel = document.createElement("jolly-scene-hierarchy");
  pane.append(panel);
  document.body.append(pane);
  panel.attach(fixture.editing);
  await pane.updateComplete;
  await panel.updateComplete;
  const search = pane.shadowRoot!.querySelector<Search>("jolly-search")!;
  const tree = panel.shadowRoot!.querySelector<Tree>("jolly-tree")!;
  await tree.updateComplete;

  return {
    ...fixture,
    coinId,
    tree,
    search,
    async type(
      text: string
    ): Promise<void> {
      await search.open();
      const input = search.shadowRoot!.querySelector("input")!;
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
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
  test("filters the tree from the pane's search", async() => {
    const { mapId, coinId, tree, type } = await mountInSearchablePane();

    await type("coin");

    assert.strictEqual(tree.filtersOut(mapId), true);
    assert.strictEqual(tree.filtersOut(coinId), false);
  });

  test("clears a search that hides a row selected elsewhere", async() => {
    const { mapId, selection, tree, search, type } = await mountInSearchablePane();
    await type("coin");

    selection.select([mapId]);
    await settle();

    assert.strictEqual(search.value, "");
    assert.strictEqual(tree.filtersOut(mapId), false);
  });

  test("keeps a search that already shows the selected row", async() => {
    const { coinId, selection, search, type } = await mountInSearchablePane();
    await type("coin");

    selection.select([coinId]);
    await settle();

    assert.strictEqual(search.value, "coin");
  });
});
