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
  const profilerPage = createProfilerPage();
  let changes = 0;
  profiler.on("change", () => changes++);

  return {
    profiler,
    ...profilerPage,
    mounts,
    changes: () => changes,
    attach: () => profiler.attach({
      root: profilerPage.root,
      logger: captureLogs().logger
    })
  };
}

describe("ProfilerDock", () => {
  test("is detached until a page dock is attached", () => {
    const { profiler, attach } = createDock();
    assert.equal(profiler.state, "detached");

    attach();

    assert.equal(profiler.state, "hidden");
  });

  test("refuses a page without a profiler dock, frame pane and pane group", () => {
    const profiler = new ProfilerDock({
      mountProfiler: () => Promise.withResolvers<MountedProfiler>().promise
    });
    const ungrouped = createProfilerPage();
    ungrouped.dock.replaceChildren(ungrouped.frame);

    for (const root of [document.createElement("div"), ungrouped.root]) {
      assert.throws(() => profiler.attach({
        root,
        logger: captureLogs().logger
      }), /no jolly-dock\[key="profiler"\] holding a jolly-pane\[key="frame"\] in a jolly-pane-group/);
    }
    assert.equal(profiler.state, "detached");
  });

  test("keeps the dock hidden until shown, then mounts the profiler once in its frame", () => {
    const { profiler, dock, frame, mounts, attach } = createDock();
    attach();

    assert.equal(dock.hidden, true);
    assert.equal(mounts.length, 0);

    profiler.hidden = false;
    profiler.hidden = true;
    profiler.hidden = false;

    assert.equal(profiler.state, "shown");
    assert.equal(dock.hidden, false);
    assert.equal(mounts.length, 1);
    assert.strictEqual(mounts[0].target, frame);
  });

  test("puts the Record action on the strip of the frame's pane group", () => {
    const { profiler, group, mounts, attach } = createDock();
    attach();

    profiler.hidden = false;

    assert.strictEqual(mounts[0].actions, group);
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

  test("toggles its own visibility without a show callback", () => {
    const { profiler, attach } = createDock();
    attach();

    profiler.toggle();
    assert.equal(profiler.state, "shown");
    profiler.toggle();
    assert.equal(profiler.state, "hidden");
  });

  test("announces each change of visibility, block and attachment", () => {
    const { profiler, attach, changes } = createDock();

    const detach = attach();
    profiler.hidden = false;
    profiler.hidden = false;
    profiler.block("busy");
    detach();

    assert.equal(changes(), 4);
    assert.equal(profiler.state, "detached");
  });

  test("aborts the mounted profiler and hides the dock when detached", () => {
    const { profiler, dock, mounts, attach } = createDock();
    const detach = attach();
    profiler.hidden = false;

    detach();

    assert.equal(mounts[0].signal?.aborted, true);
    assert.equal(dock.hidden, true);
  });

  test("a stale detach leaves a newer attachment in place", () => {
    const { profiler, attach } = createDock();
    const stale = attach();
    attach();

    stale();

    assert.equal(profiler.state, "hidden");
  });

  test("fills the passes and timeline panes, and shows each capture in the timeline", async() => {
    const flushListeners = new Set<() => void>();
    let retains = 0;
    let releases = 0;
    const { profiler, group, mounts, root, attach } = createDock({
      passesPane: {
        passes: {
          gpuTimed: false,
          retain: () => {
            retains++;

            return () => releases++;
          },
          timings: () => [{ name: "Scene", cpu: 2, gpu: null }]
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
    const detach = attach();

    profiler.hidden = false;
    await setImmediate();
    await setImmediate();

    const table = passes.querySelector("jolly-timing-table");
    assert.ok(table);
    for (const listener of flushListeners) {
      listener();
    }
    assert.equal(retains, 1);
    assert.deepEqual(table.rows, [{ name: "Scene", cpu: 2, gpu: null }]);
    assert.match(table.note, /gpu-time/);

    const exportButton = group.querySelector<HTMLElement>(":scope > jolly-button");
    assert.ok(exportButton);
    assert.equal(exportButton.hidden, true);
    const capture = {
      startedAt: 0,
      metrics: [],
      samples: [],
      frames: [],
      spans: []
    } as unknown as Parameters<NonNullable<ProfilerOptions["onCapture"]>>[0];
    mounts[0].onCapture?.(capture);
    assert.strictEqual(timeline.querySelector("jolly-capture-timeline")?.capture, capture);
    assert.equal(group.getAttribute("active"), "capture");
    assert.equal(exportButton.hidden, false);

    detach();
    assert.equal(releases, 1);
    assert.equal(flushListeners.size, 0);
    assert.equal(passes.childElementCount, 0);
    assert.equal(group.querySelector(":scope > jolly-button"), null);
    root.remove();
  });
});
