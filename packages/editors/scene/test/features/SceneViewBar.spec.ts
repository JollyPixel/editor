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
import { ScenePreview } from "#src/features/preview/ScenePreview.ts";
import "#src/features/viewport/chrome/SceneViewBar.ts";
import { SCENE_PREFERENCES } from "#src/preferences.ts";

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
  function button(
    tool: string
  ): Button {
    const found = bar.renderRoot.querySelector<Button>(`jolly-button[data-tool="${tool}"]`);
    assert.ok(found);

    return found;
  }

  return {
    preferences,
    preview,
    bar,
    button,
    async click(
      tool: string
    ): Promise<void> {
      button(tool).click();
      await bar.updateComplete;
    },
    playButton() {
      const play = button("preview-play");

      return [play.getAttribute("icon"), play.label];
    }
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("SceneViewBar", () => {
  test("shows each view preference as a toggle that flips it", async() => {
    const { preferences, button, click } = await mountViewBar();

    for (const tool of ["axes", "colliders", "highlights", "grid"] as const) {
      const before = preferences.values(SCENE_PREFERENCES)[tool];
      assert.equal(button(tool).pressed, before, tool);
      assert.equal(button(tool).title, button(tool).label, tool);
      assert.equal(button(tool).disabled, false, tool);

      await click(tool);
      assert.equal(preferences.values(SCENE_PREFERENCES)[tool], !before, tool);
      assert.equal(button(tool).pressed, !before, tool);
    }
    assert.equal(button("axes").disabled, true, "axes without a grid");
  });

  test("hiding and restoring highlights keeps the chosen style", async() => {
    const { preferences, click } = await mountViewBar();
    preferences.update(SCENE_PREFERENCES, { bounds: true });

    await click("highlights");
    await click("highlights");

    const { bounds, highlights } = preferences.values(SCENE_PREFERENCES);
    assert.ok(bounds && highlights);
  });

  test("offers every snapping setting of the scene", async() => {
    const { bar } = await mountViewBar();
    const control = bar.renderRoot.querySelector("jolly-editor-snap-control");
    assert.ok(control);

    assert.equal(control.scope, SCENE_PREFERENCES);
    assert.deepEqual(
      [control.toggle, ...control.settings],
      Object.keys(SCENE_PREFERENCES.fields).filter((key) => key.startsWith("snap"))
    );
  });

  test("pauses the preview and resumes it, or stops it and plays it from the start", async() => {
    const { preview, button, click, playButton } = await mountViewBar();
    const restarts: unknown[] = [];
    preview.subscribe("restart", (actorIds) => restarts.push(actorIds));
    assert.deepEqual(playButton(), ["pause", "Pause preview"]);

    await click("preview-play");
    assert.equal(preview.paused, true);
    assert.deepEqual(playButton(), ["play", "Resume preview"]);

    await click("preview-play");
    assert.equal(preview.playing, true);
    assert.deepEqual(playButton(), ["pause", "Pause preview"]);
    assert.deepEqual(restarts, []);

    await click("preview-stop");
    assert.equal(preview.running, false);
    assert.equal(button("preview-stop").disabled, true);
    assert.deepEqual(playButton(), ["play", "Play preview"]);

    await click("preview-play");
    assert.equal(preview.playing, true);
    assert.equal(button("preview-stop").disabled, false);
    assert.deepEqual(restarts, [null, null]);
  });
});
