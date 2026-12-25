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
  ContextMenu
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import "#src/features/view/ViewBar.ts";
import { TransformSnapping } from "#src/features/transform/snapping/TransformSnapping.ts";
import { TransformTool } from "#src/features/transform/TransformTool.ts";
import { ViewSettingsStore } from "#src/state/index.ts";
import type { ViewAngle } from "#src/features/view/viewAngles.ts";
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
    framing: { lookFrom: (angle) => void looks.push(angle) },
    reference: createReferenceFixture().images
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
    looks,
    tool,
    view,
    bar,
    query,
    button: (name: string) => query<Button>(`jolly-button[data-tool="${name}"]`),
    items: (name: string) => query<ContextMenu>(`#${name}-menu`).items.filter((item) => item !== "separator"),
    async choose(
      name: string,
      id: string
    ): Promise<void> {
      query(`#${name}-menu`).dispatchEvent(new CustomEvent("jolly-context-action", { detail: { id } }));
      await bar.updateComplete;
    }
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("ViewBar", () => {
  test("opens every menu on hover, toward the right, with the reference image after the camera", async() => {
    const { bar, button } = await mountViewBar();
    const menus = [...bar.renderRoot.querySelectorAll<ContextMenu>("jolly-context-menu")];

    assert.deepEqual(menus.map(({ hover, align }) => [hover, align]), [
      [true, "start"],
      [true, "start"],
      [true, "start"]
    ]);
    assert.equal(button("camera").title, "Camera angle");
    assert.equal(button("camera").nextElementSibling?.localName, "jolly-model-editor-reference-control");
  });

  test("lists every camera angle with its shortcut and looks from the chosen one", async() => {
    const { looks, items, choose } = await mountViewBar();

    assert.deepEqual(items("camera").map(({ id, shortcut }) => [id, shortcut]), [
      ["front", "Numpad1"],
      ["back", undefined],
      ["left", undefined],
      ["right", undefined],
      ["top", undefined],
      ["bottom", undefined],
      ["threeQuarter", undefined]
    ]);
    await choose("camera", "top");
    assert.deepEqual(looks, ["top"]);
  });

  test("names the lighting button after the mode its menu sets, unless an environment is linked", async() => {
    const { view, button, choose } = await mountViewBar();

    assert.equal(button("lighting").title, "Lighting: Studio");
    await choose("lighting", "night");
    assert.equal(view.settings.lighting, "night");
    assert.equal(button("lighting").title, "Lighting: Night");
    assert.equal(button("lighting").disabled, false);

    assert.equal((await mountViewBar(true)).button("lighting").disabled, true);
  });

  test("checks the effects that are on, flips the chosen one, and disables what needs light", async() => {
    const { view, bar, items, choose } = await mountViewBar();
    function effects() {
      return items("effects").map(({ id, checked, disabled }) => [id, checked, disabled]);
    }

    await choose("effects", "glow");
    assert.equal(view.settings.glow, false);
    assert.deepEqual(effects(), [
      ["shadows", false, false],
      ["reflections", true, false],
      ["glow", false, false]
    ]);

    view.update({ lighting: "flat" });
    await bar.updateComplete;
    assert.deepEqual(effects().map(([, , disabled]) => disabled), [true, true, false]);
  });

  test("toggles the grid and the highlights from pressed buttons", async() => {
    const { view, bar, button } = await mountViewBar();

    for (const field of ["grid", "highlights"] as const) {
      assert.equal(button(field).pressed, true, field);
      button(field).click();
      await bar.updateComplete;
      assert.deepEqual([view.settings[field], button(field).pressed], [false, false], field);
    }
  });

  test("edits the snapping of the tool's target, without a size step while animating", async() => {
    const { tool, bar, query } = await mountViewBar();
    const control = query<HTMLElementTagNameMap["jolly-editor-snap-control"]>("jolly-editor-snap-control");
    function snap() {
      return [control.label, control.toggle, control.settings.includes("snapSize")];
    }

    assert.deepEqual(snap(), ["Snap (G)", "snap", true]);
    tool.use(animateTarget());
    await bar.updateComplete;
    assert.deepEqual(snap(), ["Snap (G)", "snapAnimate", false]);
  });
});
