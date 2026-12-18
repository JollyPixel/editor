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
import { TransformSnapping } from "../../../src/features/transform/snapping/TransformSnapping.ts";
import { TransformTool } from "../../../src/features/transform/TransformTool.ts";
import { ViewSettingsStore } from "../../../src/state/index.ts";
import type { ViewAngle } from "../../../src/features/view/viewAngles.ts";
import { createReferenceFixture } from "../../fixtures/reference.ts";
import {
  animateTarget,
  buildTarget
} from "../../fixtures/transformTargets.ts";

async function mountViewBar(
  linked = false
) {
  const preferences = new Preferences();
  const tool = new TransformTool(buildTarget());
  const view = new ViewSettingsStore(preferences);
  const looks: ViewAngle[] = [];
  const bar = document.createElement("jolly-model-editor-view-bar");
  document.body.append(bar);
  bar.attach({
    view,
    environment: {
      linked,
      subscribe: () => () => undefined
    },
    snapping: new TransformSnapping({ preferences, tool }),
    shortcuts: {
      label: (text) => `${text} (G)`,
      format: (action) => (action === "view.front" ? "Numpad1" : null),
      subscribe: () => () => undefined
    },
    framing: {
      lookFrom: (angle) => {
        looks.push(angle);
      }
    },
    reference: createReferenceFixture().images
  });
  await bar.updateComplete;

  return {
    looks,
    tool,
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
  test("lists every camera angle with its shortcut and looks from the chosen one", async() => {
    const { looks, button, menu, choose } = await mountViewBar();
    const items = menu("camera-menu").items.filter((entry) => entry !== "separator");

    assert.equal(button("camera").title, "Camera angle");
    assert.deepEqual(
      items.map(({ id }) => id),
      ["front", "back", "left", "right", "top", "bottom", "threeQuarter"]
    );
    assert.equal(items[0].shortcut, "Numpad1");
    assert.equal(items[1].shortcut, undefined);

    await choose("camera-menu", "top");

    assert.deepEqual(looks, ["top"]);
  });

  test("puts the reference image button right after the camera angle", async() => {
    const { button } = await mountViewBar();

    assert.equal(
      button("camera").nextElementSibling?.localName,
      "jolly-model-editor-reference-control"
    );
  });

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

  test("edits the snapping of the tool's target, without a size step while animating", async() => {
    const { tool, bar } = await mountViewBar();
    const control = bar.renderRoot.querySelector("jolly-editor-snap-control");
    assert.ok(control);
    assert.equal(control.label, "Snap (G)");
    assert.equal(control.toggle, "snap");
    assert.ok(control.settings.includes("snapSize"));

    tool.use(animateTarget());
    await bar.updateComplete;

    assert.equal(control.toggle, "snapAnimate");
    assert.equal(control.settings.includes("snapSize"), false);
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
