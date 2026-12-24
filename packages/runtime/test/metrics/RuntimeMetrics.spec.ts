// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  createRuntime,
  mount
} from "../helpers/createRuntime.ts";

describe("RuntimeMetrics", () => {
  test("mounts what an option asks for and unmounts it on dispose", async(t) => {
    const { runtime } = createRuntime(t);
    const { metrics, overlay } = runtime;
    assert.ok(runtime.stats.definitions.some(({ id }) => id === "calls"));

    await metrics.mount({ mount: false });
    assert.deepEqual([metrics.hud, metrics.profiler], [null, null]);
    await metrics.mount();
    const { hud } = metrics;
    assert.ok(hud);
    assert.equal(metrics.profiler, null);
    await metrics.mount({ mount: false, profiler: true });
    assert.equal(metrics.hud, hud);
    assert.equal(document.querySelector("jolly-dock")?.hidden, false);

    await metrics.mount({ profiler: { hidden: true } });
    assert.notEqual(metrics.hud, hud);
    assert.equal(overlay.element.childElementCount, 1);
    const docks = document.querySelectorAll("jolly-dock");
    assert.equal(docks.length, 1);
    assert.equal(docks[0].hidden, true);

    runtime.dispose();
    assert.deepEqual([metrics.hud, metrics.profiler], [null, null]);
    assert.equal(overlay.element.childElementCount, 0);
    assert.equal(document.querySelector("jolly-dock"), null);
  });

  test("keeps one profiler and unmounts it when its signal aborts", async(t) => {
    const { runtime: { metrics } } = createRuntime(t);
    const target = document.createElement("div");
    const [first, second, late] = [new AbortController(), new AbortController(), new AbortController()];

    await metrics.mountProfiler({ target, signal: first.signal });
    const current = await metrics.mountProfiler({ target, signal: second.signal });
    assert.equal(target.childElementCount, 3);
    first.abort();
    const mounting = metrics.mountProfiler({ target, signal: late.signal });
    late.abort();
    await mounting;
    assert.equal(metrics.profiler, current);
    assert.equal(target.childElementCount, 3);

    second.abort();
    assert.equal(metrics.profiler, null);
    assert.equal(target.childElementCount, 0);
  });

  test("the profiler drawer opens a bottom dock toggled by its key until disposed", async(t) => {
    mount(t, document.createElement("jolly-scope")).style.setProperty("color-scheme", "light");
    const { runtime, world } = createRuntime(t);
    const drawer = await runtime.metrics.mountProfilerDrawer({
      title: "Game profiler",
      storageKey: "game",
      toggleKey: "F9"
    });
    const dock = document.querySelector("jolly-dock");
    const toggle = world.keys.get("F9");
    assert.ok(dock && toggle);

    assert.deepEqual([dock.side, dock.overlay, dock.storageKey], ["bottom", true, "game"]);
    assert.equal(dock.querySelector("jolly-pane")?.heading, "Game profiler");
    assert.equal(dock.parentElement?.getAttribute("theme"), "light");
    assert.ok(dock.contains(drawer.element));
    for (const [repeat, hidden] of [[false, true], [true, true], [false, false]]) {
      toggle(new KeyboardEvent("keydown", { code: "F9", repeat }));
      assert.deepEqual([drawer.hidden, dock.hidden], [hidden, hidden]);
    }

    drawer.dispose();
    assert.equal(world.keys.size, 0);
    assert.equal(document.querySelector("jolly-dock"), null);
  });
});
