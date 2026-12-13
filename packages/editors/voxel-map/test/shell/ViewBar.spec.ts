// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import type {
  Button,
  ContextMenu,
  ContextMenuEntry,
  ContextMenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import "../../src/shell/toolbar/ViewBar.ts";
import { ViewStore } from "../../src/state/index.ts";

async function mountViewBar(
  linked = false
) {
  const view = new ViewStore(new Preferences());
  const bar = document.createElement("voxel-view-bar");
  document.body.append(bar);
  bar.attach({
    state: {
      view,
      shortcuts: {
        format: (action) => (action === "view.glow" ? "G" : null),
        label: (text) => text,
        subscribe: () => () => undefined
      }
    },
    environment: {
      linked,
      subscribe: () => () => undefined
    }
  });
  await bar.updateComplete;

  return {
    view,
    bar,
    button(
      tool: string
    ): Button {
      const button = bar.renderRoot.querySelector<Button>(`jolly-button[data-tool="${tool}"]`);
      assert.ok(button);

      return button;
    },
    items(
      id: string
    ): readonly ContextMenuEntry[] {
      const menu = bar.renderRoot.querySelector<ContextMenu>(`#${id}`);
      assert.ok(menu);

      return menu.items;
    },
    async choose(
      id: string,
      action: string
    ): Promise<void> {
      const element = bar.renderRoot.querySelector(`#${id}`);
      assert.ok(element);
      element.dispatchEvent(
        new CustomEvent("jolly-context-action", { detail: { id: action } })
      );
      await bar.updateComplete;
    }
  };
}

function item(
  entries: readonly ContextMenuEntry[],
  id: string
): ContextMenuItem {
  const found = entries.find((entry) => entry !== "separator" && entry.id === id);
  assert.ok(found !== undefined && found !== "separator", `no "${id}" item`);

  return found;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("voxel-map ViewBar", () => {
  test("switches the lighting from its menu and names the button after it", async() => {
    const { view, button, choose } = await mountViewBar();

    await choose("lighting-menu", "day");

    assert.equal(view.settings.lighting, "day");
    assert.equal(button("lighting").title, "Lighting: Day");
  });

  test("opens every menu on hover, below its button and toward the right", async() => {
    const { bar } = await mountViewBar();

    for (const menu of bar.renderRoot.querySelectorAll<ContextMenu>("jolly-context-menu")) {
      assert.equal(menu.hover, true, menu.id);
      assert.equal(menu.align, "start", menu.id);
    }
  });

  test("disables the lighting button while an environment is linked", async() => {
    const { button } = await mountViewBar(true);

    assert.equal(button("lighting").disabled, true);
  });

  test("toggles the grid and shows it pressed while it is on", async() => {
    const { view, bar, button } = await mountViewBar();
    const grid = view.settings.grid;

    button("grid").click();
    await bar.updateComplete;

    assert.equal(view.settings.grid, !grid);
    assert.equal(button("grid").pressed, !grid);
  });

  test("lists every effect as a checked item, with its shortcut, and flips the chosen one", async() => {
    const { view, items, choose } = await mountViewBar();
    const occlusion = view.settings.ambientOcclusion;

    assert.deepEqual(
      items("effects-menu").map((entry) => (entry === "separator" ? entry : entry.id)),
      ["shadows", "ambientOcclusion", "blockLight", "glow", "reflections"]
    );
    assert.equal(item(items("effects-menu"), "glow").shortcut, "G");
    await choose("effects-menu", "ambientOcclusion");

    assert.equal(view.settings.ambientOcclusion, !occlusion);
    assert.equal(item(items("effects-menu"), "ambientOcclusion").checked, !occlusion);
  });

  test("toggles chunk bounds and picks the voxel inspector mode from its submenu", async() => {
    const { view, items, choose } = await mountViewBar();

    await choose("overlays-menu", "chunkBounds");
    await choose("overlays-menu", "inspector:wireframe");

    assert.equal(view.settings.chunkBounds, true);
    assert.equal(view.settings.inspector, "wireframe");
    const inspector = item(items("overlays-menu"), "inspector").items;
    assert.ok(inspector);
    assert.equal(item(inspector, "inspector:wireframe").checked, true);
    assert.equal(item(inspector, "inspector:off").checked, false);
  });
});
