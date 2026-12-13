// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { StatsRecorder } from "@jolly-pixel/profiler";
import {
  FrameCadence,
  GameLoop,
  ManualFrameSource
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import {
  PerformanceStatsHud,
  type PerformanceStatsHost
} from "../../src/metrics/PerformanceStatsHud.ts";
import { OverlayLayer } from "../../src/overlay/OverlayLayer.ts";

describe("PerformanceStatsHud", () => {
  test("shows the idle badge on a loop already asleep", () => {
    const { host, source, dispose } = createHost(0);
    host.loop.start();
    assert.equal(source.running, false);

    const hud = new PerformanceStatsHud(host);

    try {
      assert.equal(queryBadge(host).hidden, false);
    }
    finally {
      hud.dispose();
      dispose();
    }
  });

  test("the idle badge follows the loop sleeping and waking", () => {
    const { host, source, dispose } = createHost(1);
    host.loop.start();

    const hud = new PerformanceStatsHud(host);

    try {
      const badge = queryBadge(host);
      assert.equal(badge.hidden, true);

      source.step(16);
      assert.equal(badge.hidden, false);

      host.loop.invalidate();
      assert.equal(badge.hidden, true);

      source.step(16);
      host.loop.stop();
      assert.equal(badge.hidden, true);
    }
    finally {
      hud.dispose();
      dispose();
    }
  });

  test("the badge names a throttled or overloaded cadence while awake", () => {
    const { host, source, cadence, dispose } = createHost(1);
    host.loop.start();
    const hud = new PerformanceStatsHud(host);

    try {
      const badge = queryBadge(host);
      cadence.emit("change", {
        state: "throttled",
        refreshFps: 30,
        displayFps: 60
      });
      assert.equal(badge.hidden, false);
      assert.equal(badge.textContent, "THROTTLED");
      assert.match(badge.title, /30 of 60 fps/);

      source.step(16);
      assert.equal(badge.textContent, "IDLE");

      host.loop.invalidate();
      assert.equal(badge.textContent, "THROTTLED");

      cadence.emit("change", {
        state: "overloaded",
        refreshFps: 60,
        displayFps: 60
      });
      assert.equal(badge.textContent, "OVERLOADED");

      cadence.emit("change", {
        state: "display",
        refreshFps: 60,
        displayFps: 60
      });
      assert.equal(badge.hidden, true);
    }
    finally {
      hud.dispose();
      dispose();
    }
  });

  test("hidden hides the mounted HUD until shown again", () => {
    const { host, dispose } = createHost(0);
    const hud = new PerformanceStatsHud(host);
    const frame = queryBadge(host).parentElement;
    assert.ok(frame);

    try {
      assert.equal(hud.hidden, false);

      hud.hidden = true;
      assert.equal(frame.hidden, true);
      assert.equal(host.overlay.element.contains(frame), true);

      hud.hidden = false;
      assert.equal(frame.hidden, false);
    }
    finally {
      hud.dispose();
      dispose();
    }
  });

  test("dispose() unmounts the HUD and stops following the loop", () => {
    const { host, source, dispose } = createHost(1);
    host.loop.start();
    const hud = new PerformanceStatsHud(host);
    const badge = queryBadge(host);

    hud.dispose();
    source.step(16);

    assert.equal(host.overlay.element.childElementCount, 0);
    assert.equal(badge.hidden, true);
    dispose();
  });
});

function createHost(
  trailingRenders: number
) {
  const canvas = document.createElement("canvas");
  document.body.appendChild(canvas);
  const source = new ManualFrameSource();
  const loop = new GameLoop({
    source,
    keepAlive: () => false,
    trailingRenders
  });
  const cadence = new FrameCadence(loop.scheduler);
  const host: PerformanceStatsHost = {
    recorder: new StatsRecorder(),
    overlay: new OverlayLayer(canvas),
    loop,
    cadence
  };

  return {
    host,
    source,
    cadence,
    dispose(): void {
      host.overlay.dispose();
      canvas.remove();
    }
  };
}

function queryBadge(
  host: PerformanceStatsHost
): HTMLElement {
  const badge = [...host.overlay.element.querySelectorAll("span")]
    .find((element) => element.textContent === "IDLE");
  assert.ok(badge);

  return badge;
}
