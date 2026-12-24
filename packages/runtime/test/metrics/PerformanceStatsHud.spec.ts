// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import {
  createRuntime,
  mount
} from "../helpers/createRuntime.ts";

function startRuntime(t: TestContext) {
  const fixture = createRuntime(t, { renderOnDemand: true, loop: { idleDelay: 0 } });
  fixture.runtime.start();

  return {
    ...fixture,
    sleep: () => fixture.source.run([16, 16]),
    badge(): HTMLElement {
      const badge = fixture.runtime.overlay.element.querySelector("span");
      assert.ok(badge);

      return badge;
    }
  };
}

describe("PerformanceStatsHud", () => {
  test("the idle badge follows the loop from mounting to dispose", async(t) => {
    const { runtime, sleep, badge } = startRuntime(t);
    sleep();
    const hud = await runtime.metrics.mountHud();
    const idle = badge();
    assert.deepEqual([idle.hidden, idle.textContent], [false, "IDLE"]);

    runtime.loop.invalidate();
    assert.equal(idle.hidden, true);
    sleep();
    assert.equal(idle.hidden, false);
    runtime.stop();
    assert.equal(idle.hidden, true);

    hud.dispose();
    runtime.start();
    sleep();
    assert.equal(idle.hidden, true);
    assert.equal(runtime.overlay.element.childElementCount, 0);
  });

  test("the badge names a throttled or overloaded cadence while awake", async(t) => {
    const { runtime, sleep, badge } = startRuntime(t);
    await runtime.metrics.mountHud();
    const label = badge();

    runtime.cadence.emit("change", { state: "throttled", refreshFps: 30.2, displayFps: 59.9 });
    assert.deepEqual([label.hidden, label.textContent], [false, "THROTTLED"]);
    assert.match(label.title, /30 of 60 fps/);
    sleep();
    assert.equal(label.textContent, "IDLE");
    assert.match(label.title, /paused/);
    runtime.loop.invalidate();
    assert.equal(label.textContent, "THROTTLED");

    runtime.cadence.emit("change", { state: "overloaded", refreshFps: 60, displayFps: 60 });
    assert.equal(label.textContent, "OVERLOADED");
    assert.match(label.title, /longer to draw/);
    runtime.cadence.emit("change", { state: "display", refreshFps: 60, displayFps: 60 });
    assert.equal(label.hidden, true);
  });

  test("shows the recorder where asked, in the page theme, until hidden", async(t) => {
    const page = mount(t, document.createElement("jolly-scope"));
    page.style.setProperty("color-scheme", "light");
    const { runtime, badge } = startRuntime(t);
    const hud = await runtime.metrics.mountHud();
    const frame = badge().parentElement;
    const slot = runtime.overlay.element.firstElementChild as HTMLElement;
    assert.ok(frame);

    assert.equal(frame.querySelector("jolly-stats")?.recorder, runtime.stats);
    assert.equal(slot.querySelector("jolly-scope")?.getAttribute("theme"), "light");
    assert.deepEqual([slot.style.top, slot.style.left, slot.style.pointerEvents], ["8px", "8px", "auto"]);
    assert.equal(hud.hidden, false);
    hud.hidden = true;
    assert.deepEqual([hud.hidden, frame.hidden], [true, true]);
    hud.hidden = false;
    assert.equal(frame.hidden, false);

    await runtime.metrics.mount({ position: "bottom-right", inset: 20 });
    const moved = runtime.overlay.element.firstElementChild as HTMLElement;
    assert.deepEqual([moved.style.bottom, moved.style.right], ["20px", "20px"]);
  });
});
