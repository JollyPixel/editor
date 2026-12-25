// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import type {
  Button,
  ContextMenu,
  ContextMenuEntry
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

  function query<TElement extends Element>(
    selector: string
  ): TElement {
    const element = bar.renderRoot.querySelector<TElement>(selector);
    assert.ok(element, selector);

    return element;
  }

  return {
    view,
    bar,
    button: (tool: string) => query<Button>(`jolly-button[data-tool="${tool}"]`),
    items: (menu: string) => describeItems(query<ContextMenu>(`#${menu}-menu`).items),
    async choose(
      menu: string,
      id: string
    ): Promise<void> {
      query(`#${menu}-menu`).dispatchEvent(
        new CustomEvent("jolly-context-action", { detail: { id } })
      );
      await bar.updateComplete;
    }
  };
}

function describeItems(
  entries: readonly ContextMenuEntry[]
): string[] {
  return entries.flatMap((entry) => {
    if (entry === "separator") {
      return ["-"];
    }
    const { id, checked = false, shortcut, items = [] } = entry;

    return [
      [id, checked && "on", shortcut].filter(Boolean).join(" "),
      ...describeItems(items)
    ];
  });
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("voxel-map ViewBar", () => {
  test("names the lighting button after the chosen light, or the linked environment", async() => {
    const { view, button, choose } = await mountViewBar();

    await choose("lighting", "day");
    assert.equal(view.settings.lighting, "day");
    assert.equal(button("lighting").title, "Lighting: Day");
    assert.equal(button("lighting").disabled, false);

    const linked = await mountViewBar(true);
    assert.equal(linked.button("lighting").disabled, true);
    assert.equal(
      linked.button("lighting").title,
      "Lighting comes from the linked environment"
    );
  });

  test("opens every menu on hover, below its button and toward the right", async() => {
    const { bar } = await mountViewBar();

    assert.deepEqual(
      Array.from(
        bar.renderRoot.querySelectorAll<ContextMenu>("jolly-context-menu"),
        ({ id, hover, align }) => [id, hover, align]
      ),
      ["lighting-menu", "effects-menu", "overlays-menu"].map((id) => [id, true, "start"])
    );
  });

  test("toggles the grid and shows it pressed while it is on", async() => {
    const { view, bar, button } = await mountViewBar();
    assert.equal(button("grid").pressed, true);

    button("grid").click();
    await bar.updateComplete;

    assert.equal(view.settings.grid, false);
    assert.equal(button("grid").pressed, false);
  });

  test("checks the effects and overlays that are on, and flips the chosen one", async() => {
    const { view, items, choose } = await mountViewBar();
    assert.deepEqual(items("effects"), [
      "shadows",
      "ambientOcclusion",
      "blockLight on",
      "glow on G",
      "reflections"
    ]);

    await choose("effects", "ambientOcclusion");
    await choose("effects", "glow");
    await choose("overlays", "chunkBounds");
    await choose("overlays", "inspector:wireframe");
    await choose("overlays", "unknown");

    const { ambientOcclusion, glow, chunkBounds, inspector } = view.settings;
    assert.deepEqual(
      [ambientOcclusion, glow, chunkBounds, inspector],
      [true, false, true, "wireframe"]
    );
    assert.ok(items("effects").includes("ambientOcclusion on"));
    assert.ok(items("effects").includes("glow G"));
    assert.ok(items("overlays").includes("chunkBounds on"));
    assert.deepEqual(
      items("overlays").filter((item) => item.startsWith("inspector:") && item.endsWith(" on")),
      ["inspector:wireframe on"]
    );
  });
});
