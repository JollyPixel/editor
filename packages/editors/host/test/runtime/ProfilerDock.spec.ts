// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { ProfilerOptions } from "@jolly-pixel/runtime";

// Import Internal Dependencies
import {
  ProfilerDock,
  type MountedProfiler,
  type ProfilerDockOptions
} from "#src/runtime/ProfilerDock.ts";
import { captureLogs } from "../helpers/logs.ts";
import { createProfilerPage } from "../helpers/runtime/profilerPage.ts";

function createDock(
  options: ProfilerDockOptions = {},
  mount: () => Promise<MountedProfiler> = () => Promise.withResolvers<MountedProfiler>().promise
) {
  const mounts: ProfilerOptions[] = [];
  const profiler = new ProfilerDock({
    mountProfiler: (mountOptions) => {
      mounts.push(mountOptions);

      return mount();
    }
  }, options);
  const page = createProfilerPage();
  let changes = 0;
  profiler.on("change", () => changes++);

  return {
    profiler,
    ...page,
    mounts,
    changes: () => changes,
    attach: (root = page.root) => profiler.attach({
      root,
      logger: captureLogs().logger
    })
  };
}

describe("ProfilerDock", () => {
  test("refuses a page without a profiler dock, frame pane and pane group", () => {
    const { profiler, attach } = createDock();
    const ungrouped = createProfilerPage();
    ungrouped.dock.replaceChildren(ungrouped.frame);

    for (const root of [document.createElement("div"), ungrouped.root]) {
      assert.throws(
        () => attach(root),
        /no jolly-dock\[key="profiler"\] holding a jolly-pane\[key="frame"\] in a jolly-pane-group/
      );
    }
    assert.equal(profiler.state, "detached");
  });

  test("stays hidden until shown, mounts once in its frame, and aborts when detached", () => {
    const { profiler, dock, frame, group, mounts, attach, changes } = createDock();
    const detach = attach();
    assert.equal(profiler.state, "hidden");
    assert.equal(dock.hidden, true);
    assert.equal(mounts.length, 0);

    profiler.toggle();
    profiler.toggle();
    assert.equal(profiler.state, "hidden");
    profiler.hidden = false;
    profiler.hidden = false;
    assert.equal(profiler.state, "shown");
    assert.equal(dock.hidden, false);
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].target, frame);
    assert.equal(mounts[0].actions, group);

    detach();
    assert.equal(changes(), 5);
    assert.equal(profiler.state, "detached");
    assert.equal(mounts[0].signal?.aborted, true);
    assert.equal(dock.hidden, true);
  });

  test("reports whether the mounted profiler records until detached", async() => {
    const mounted = { recording: false };
    const { profiler, mounts, attach, changes } = createDock({}, () => Promise.resolve(mounted));
    const detach = attach();
    profiler.hidden = false;
    await setImmediate();
    const before = changes();

    mounted.recording = true;
    mounts[0].onRecordingChange?.(true);
    assert.equal(profiler.recording, true);
    assert.equal(changes(), before + 1);

    detach();
    assert.equal(profiler.recording, false);
  });

  test("mounts again on the next show after a failed mount", async() => {
    const { profiler, mounts, attach } = createDock({}, () => Promise.reject(new Error("offline")));
    attach();

    profiler.hidden = false;
    await setImmediate();
    profiler.hidden = true;
    profiler.hidden = false;

    assert.equal(mounts.length, 2);
  });

  test("hides a shown dock while blocked and restores it once unblocked", () => {
    const { profiler, dock, attach } = createDock();
    attach();
    profiler.hidden = false;

    profiler.block("Close the timeline to profile");
    assert.equal(profiler.state, "blocked");
    assert.equal(dock.hidden, true);
    assert.equal(profiler.blockedBy, "Close the timeline to profile");

    profiler.block(null);
    assert.equal(profiler.state, "shown");
    assert.equal(dock.hidden, false);
  });

  test("toggles through its show callback, and never while blocked or detached", () => {
    const shown: boolean[] = [];
    const { profiler, attach } = createDock({
      show: (visible) => shown.push(visible)
    });

    profiler.toggle();
    attach();
    profiler.toggle();
    profiler.hidden = false;
    profiler.toggle();
    profiler.block("busy");
    profiler.toggle();

    assert.deepEqual(shown, [true, false]);
  });

  test("a stale detach leaves a newer attachment in place", () => {
    const { profiler, attach } = createDock();
    const stale = attach();
    attach();

    stale();

    assert.equal(profiler.state, "hidden");
  });

  test("fills the passes and timeline panes, and shows each capture in the timeline", async(t) => {
    const flushListeners = new Set<() => void>();
    let retains = 0;
    const rows = [
      {
        name: "Scene",
        cpu: 2,
        gpu: null
      }
    ];
    const { profiler, group, mounts, root, attach } = createDock({
      passesPane: {
        passes: {
          gpuTimed: false,
          retain: () => {
            retains++;

            return () => retains--;
          },
          timings: () => rows
        },
        flushes: {
          subscribe: (listener) => {
            flushListeners.add(listener);

            return () => flushListeners.delete(listener);
          }
        }
      }
    }, () => Promise.resolve({ recording: false }));
    const passes = document.createElement("jolly-pane");
    passes.setAttribute("key", "passes");
    const timeline = document.createElement("jolly-pane");
    timeline.setAttribute("key", "capture");
    group.append(passes, timeline);
    document.body.append(root);
    t.after(() => root.remove());
    const detach = attach();

    profiler.hidden = false;
    const table = await t.waitFor(() => {
      const mounted = passes.querySelector("jolly-timing-table");
      assert.ok(mounted && mounts.length === 1);

      return mounted;
    });
    for (const listener of flushListeners) {
      listener();
    }
    assert.equal(retains, 1);
    assert.deepEqual(table.rows, rows);
    assert.match(table.note, /gpu-time/);

    const exportButton = group.querySelector<HTMLElement>(":scope > jolly-button");
    assert.equal(exportButton?.hidden, true);
    const capture = {
      startedAt: 0,
      metrics: [],
      samples: [],
      frames: [],
      spans: []
    } as unknown as Parameters<NonNullable<ProfilerOptions["onCapture"]>>[0];
    mounts[0].onCapture?.(capture);
    assert.equal(timeline.querySelector("jolly-capture-timeline")?.capture, capture);
    assert.equal(group.getAttribute("active"), "capture");
    assert.equal(exportButton.hidden, false);

    detach();
    assert.equal(retains, 0);
    assert.equal(flushListeners.size, 0);
    assert.equal(passes.childElementCount + timeline.childElementCount, 0);
    assert.equal(group.querySelector(":scope > jolly-button"), null);
  });
});
