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
  ContextMenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import "../../../src/features/view/ViewBar.ts";
import { ViewSettingsStore } from "../../../src/state/index.ts";

async function mountViewBar(
  linked = false
) {
  const view = new ViewSettingsStore(new Preferences());
  const bar = document.createElement("jolly-model-editor-view-bar");
  document.body.append(bar);
  bar.attach({
    view,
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
    menu(
      id: string
    ): ContextMenu {
      const menu = bar.renderRoot.querySelector<ContextMenu>(`#${id}`);
      assert.ok(menu);

      return menu;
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

function effect(
  menu: ContextMenu,
  id: string
): ContextMenuItem {
  const item = menu.items.find((entry) => entry !== "separator" && entry.id === id);
  assert.ok(item !== undefined && item !== "separator", `no "${id}" effect`);

  return item;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("ViewBar", () => {
  test("names the lighting button after the current mode and switches it from its menu", async() => {
    const { view, button, choose } = await mountViewBar();

    assert.equal(button("lighting").title, "Lighting: Studio");
    await choose("lighting-menu", "night");

    assert.equal(view.settings.lighting, "night");
    assert.equal(button("lighting").title, "Lighting: Night");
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

  test("lists the effects as checked items and flips the chosen one", async() => {
    const { view, menu, choose } = await mountViewBar();
    const glow = view.settings.glow;

    assert.equal(effect(menu("effects-menu"), "glow").checked, glow);
    await choose("effects-menu", "glow");

    assert.equal(view.settings.glow, !glow);
    assert.equal(effect(menu("effects-menu"), "glow").checked, !glow);
  });

  test("toggles the grid and the highlights from pressed buttons", async() => {
    const { view, bar, button } = await mountViewBar();

    for (const field of ["grid", "highlights"] as const) {
      assert.equal(button(field).pressed, true, field);
      button(field).click();
      await bar.updateComplete;

      assert.equal(view.settings[field], false, field);
      assert.equal(button(field).pressed, false, field);
    }
  });

  test("disables shadows and reflections under flat lighting", async() => {
    const { view, bar, menu } = await mountViewBar();

    view.update({ lighting: "flat" });
    await bar.updateComplete;

    assert.equal(effect(menu("effects-menu"), "shadows").disabled, true);
    assert.equal(effect(menu("effects-menu"), "reflections").disabled, true);
    assert.equal(effect(menu("effects-menu"), "glow").disabled, false);
  });
});
