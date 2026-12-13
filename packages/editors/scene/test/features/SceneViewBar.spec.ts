// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import "../../src/features/viewport/chrome/SceneViewBar.ts";
import { SCENE_PREFERENCES } from "../../src/preferences.ts";

async function mountViewBar() {
  const preferences = new Preferences();
  const bar = document.createElement("jolly-scene-view-bar");
  document.body.append(bar);
  bar.attach({
    preferences,
    shortcuts: {
      label: (text) => text,
      subscribe: () => () => undefined
    }
  });
  await bar.updateComplete;

  return {
    preferences,
    bar,
    button(
      tool: string
    ): Button {
      const button = bar.renderRoot.querySelector<Button>(`jolly-button[data-tool="${tool}"]`);
      assert.ok(button);

      return button;
    }
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("SceneViewBar", () => {
  test("shows each view preference as a pressed or released toggle", async() => {
    const { preferences, button } = await mountViewBar();
    const values = preferences.values(SCENE_PREFERENCES);

    for (const tool of ["grid", "axes", "colliders", "snap"] as const) {
      assert.equal(button(tool).pressed, values[tool], tool);
      assert.equal(button(tool).title, button(tool).label, tool);
    }
  });

  test("flips the preference on click and repaints from it", async() => {
    const { preferences, bar, button } = await mountViewBar();

    button("snap").click();
    await bar.updateComplete;

    assert.equal(preferences.values(SCENE_PREFERENCES).snap, true);
    assert.equal(button("snap").pressed, true);
  });

  test("puts a separator between each group of toggles", async() => {
    const { bar } = await mountViewBar();

    assert.deepEqual(
      [...bar.renderRoot.children].map((child) => child.getAttribute("aria-label") ?? child.className),
      ["Grid", "separator", "Physics", "separator", "Snapping"]
    );
  });

  test("disables the axes toggle while the grid is hidden", async() => {
    const { preferences, bar, button } = await mountViewBar();

    preferences.update(SCENE_PREFERENCES, { grid: false });
    await bar.updateComplete;

    assert.equal(button("axes").disabled, true);
  });
});
