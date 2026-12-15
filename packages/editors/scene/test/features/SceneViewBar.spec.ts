// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SnapControl } from "@jolly-pixel/editor.host/ui";
import { Preferences } from "@jolly-pixel/preferences";
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { ScenePreview } from "../../src/features/preview/ScenePreview.ts";
import "../../src/features/viewport/chrome/SceneViewBar.ts";
import { SCENE_PREFERENCES } from "../../src/preferences.ts";

async function mountViewBar() {
  const preferences = new Preferences();
  const preview = new ScenePreview(preferences);
  const bar = document.createElement("jolly-scene-view-bar");
  document.body.append(bar);
  bar.attach({
    preferences,
    preview,
    shortcuts: {
      label: (text) => text,
      subscribe: () => () => undefined
    }
  });
  await bar.updateComplete;

  return {
    preferences,
    preview,
    bar,
    snapControl(): SnapControl {
      const control = bar.renderRoot.querySelector("jolly-editor-snap-control");
      assert.ok(control);

      return control;
    },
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

    for (const tool of ["grid", "axes", "colliders"] as const) {
      assert.equal(button(tool).pressed, values[tool], tool);
      assert.equal(button(tool).title, button(tool).label, tool);
    }
  });

  test("flips the preference on click and repaints from it", async() => {
    const { preferences, bar, button } = await mountViewBar();

    button("colliders").click();
    await bar.updateComplete;

    assert.equal(preferences.values(SCENE_PREFERENCES).colliders, false);
    assert.equal(button("colliders").pressed, false);
  });

  test("offers every snapping setting of the scene", async() => {
    const { snapControl } = await mountViewBar();
    const { scope, toggle, settings } = snapControl();

    assert.equal(scope, SCENE_PREFERENCES);
    assert.deepEqual(
      [toggle, ...settings],
      Object.keys(SCENE_PREFERENCES.fields).filter((key) => key.startsWith("snap"))
    );
  });

  test("puts a separator between each group of toggles", async() => {
    const { bar } = await mountViewBar();

    assert.deepEqual(
      [...bar.renderRoot.children].map(
        (child) => child.getAttribute("aria-label") ?? (child.className || child.localName)
      ),
      ["Grid", "separator", "Physics", "separator", "Preview", "separator", "jolly-editor-snap-control"]
    );
  });

  test("disables the axes toggle while the grid is hidden", async() => {
    const { preferences, bar, button } = await mountViewBar();

    preferences.update(SCENE_PREFERENCES, { grid: false });
    await bar.updateComplete;

    assert.equal(button("axes").disabled, true);
  });

  test("shows Pause while the preview plays, and resumes it where it paused", async() => {
    const { preview, bar, button } = await mountViewBar();
    const restarts: (readonly string[] | null)[] = [];
    preview.subscribe("restart", (actorIds) => restarts.push(actorIds));
    assert.equal(button("preview-play").getAttribute("icon"), "pause");
    assert.equal(button("preview-play").label, "Pause preview");

    button("preview-play").click();
    await bar.updateComplete;
    assert.equal(preview.paused, true);
    assert.equal(button("preview-play").getAttribute("icon"), "play");
    assert.equal(button("preview-play").label, "Resume preview");

    button("preview-play").click();
    await bar.updateComplete;
    assert.equal(preview.playing, true);
    assert.equal(button("preview-play").getAttribute("icon"), "pause");
    assert.deepEqual(restarts, []);
  });

  test("stops the preview, then plays it again from the start", async() => {
    const { preferences, preview, bar, button } = await mountViewBar();
    const restarts: (readonly string[] | null)[] = [];
    preview.subscribe("restart", (actorIds) => restarts.push(actorIds));

    button("preview-stop").click();
    await bar.updateComplete;
    assert.equal(preferences.values(SCENE_PREFERENCES).preview, false);
    assert.equal(preview.running, false);
    assert.equal(button("preview-stop").disabled, true);
    assert.equal(button("preview-play").getAttribute("icon"), "play");
    assert.equal(button("preview-play").label, "Play preview");

    button("preview-play").click();
    await bar.updateComplete;
    assert.equal(preview.playing, true);
    assert.equal(button("preview-stop").disabled, false);
    assert.deepEqual(restarts, [null, null]);
  });
});
