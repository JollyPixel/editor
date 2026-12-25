// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { TargetPath } from "@jolly-pixel/lantern";
import type { ProfilerOptions } from "@jolly-pixel/runtime";
import type {
  Button,
  ContextMenu
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { ProfilerDock } from "#src/runtime/ProfilerDock.ts";
import { REPLAY_TOUR_STEP } from "#src/ui/lantern/replayTourStep.ts";
import { silentLogger } from "../helpers/logs.ts";
import { record } from "../helpers/rooms.ts";
import { createProfilerPage } from "../helpers/runtime/profilerPage.ts";
import {
  createLantern,
  tour
} from "../helpers/ui/lantern.ts";
import { find } from "../helpers/ui/elements.ts";
import {
  createToolbarArchives,
  fakeTargets,
  mountToolbar,
  pickMenuItem
} from "../helpers/ui/toolbar.ts";

describe("EditorToolbar actions", () => {
  afterEach(() => document.body.replaceChildren());

  test("the replay target opens a menu of the tours, gone with the last tour", async() => {
    const { lantern } = createLantern();
    const basics = tour("basics");
    const release = lantern.register(basics);
    const element = await mountToolbar({ lantern });
    assert.ok(!element.hasAttribute("empty"));

    const button = new TargetPath(REPLAY_TOUR_STEP.target).resolve(document);
    assert.ok(button instanceof HTMLElement);
    button.click();
    await pickMenuItem(element, "tour:basics");
    assert.equal(lantern.current?.tour, basics);

    lantern.current?.skip();
    release();
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));
    assert.equal(element.renderRoot.querySelector("#more-actions"), null);
  });

  test("resting on the menu button fills the hover menu, whose picked item runs without a click", async() => {
    let toggles = 0;
    const element = await mountToolbar({
      shell: {
        framed: true,
        toggleWindow: () => toggles++
      }
    });
    assert.ok(!element.hasAttribute("empty"));
    assert.ok(find<ContextMenu>(element, "#toolbar-menu").hover);

    find(element, "#more-actions").dispatchEvent(new PointerEvent("pointerenter"));
    const items = await pickMenuItem(element, "window");

    assert.deepEqual(items.map((item) => item !== "separator" && item.label), ["Open in new window"]);
    assert.equal(toggles, 1);
  });

  test("shows why a picked action failed, and refuses a disabled one", async() => {
    const element = await mountToolbar({
      targets: fakeTargets([record("forest", "voxelmap")]).targets,
      archives: createToolbarArchives({
        download: () => Promise.reject(new Error("offline"))
      })
    });
    find(element, "#more-actions").click();

    await pickMenuItem(element, "delete");
    assert.equal(element.renderRoot.querySelector(".error"), null);
    await pickMenuItem(element, "export");
    assert.equal(find(element, ".error").textContent, "offline");
  });

  test("the profiler toggle follows the dock once attached: pressed, recording, blocked", async() => {
    const mounts: ProfilerOptions[] = [];
    const mounted = { recording: false };
    const profiler = new ProfilerDock({
      mountProfiler: (options) => {
        mounts.push(options);

        return Promise.resolve(mounted);
      }
    });
    const element = await mountToolbar({ profiler });
    assert.equal(element.renderRoot.querySelector("#profiler-toggle"), null);
    assert.ok(element.hasAttribute("empty"));

    profiler.attach({
      root: createProfilerPage().root,
      logger: silentLogger()
    });
    await element.updateComplete;
    assert.ok(!element.hasAttribute("empty"));
    const button = find<Button>(element, "#profiler-toggle");
    assert.equal(button.pressed, false);

    button.click();
    await setImmediate();
    assert.equal(profiler.state, "shown");
    assert.equal(button.pressed, true);

    mounted.recording = true;
    mounts[0].onRecordingChange?.(true);
    await element.updateComplete;
    assert.ok(button.hasAttribute("data-recording"));
    assert.match(button.title, /^Profiler, recording/);

    profiler.block("Close the timeline to profile");
    await element.updateComplete;
    assert.equal(button.disabled, true);
    assert.equal(button.title, "Close the timeline to profile");
  });
});
