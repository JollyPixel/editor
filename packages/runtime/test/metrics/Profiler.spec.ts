// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Third-party Dependencies
import type { Capture } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { ProfilerOptions } from "../../src/metrics/Profiler.ts";
import {
  createRuntime,
  mount
} from "../helpers/createRuntime.ts";
import { stubProperty } from "../helpers/stubProperty.ts";

async function mountProfiler(
  t: TestContext,
  options: Partial<ProfilerOptions> = {}
) {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const { runtime } = createRuntime(t);
  const target = mount(t, document.createElement("div"));
  const profiler = await runtime.metrics.mountProfiler({ target, ...options });
  const actions = options.actions ?? target;
  const button = actions.querySelector("jolly-button");
  const status = actions.querySelector<HTMLElement>("[role=status]");
  assert.ok(button && status);

  return {
    captures: runtime.captures,
    stats: runtime.stats,
    target,
    profiler,
    button,
    status,
    flush(): void {
      now += 250;
      runtime.stats.begin();
      runtime.stats.end();
    }
  };
}

describe("Profiler", () => {
  test("fills the target with the board and the actions element with the Record action", async(t) => {
    const actions = document.createElement("div");
    const { stats, target, profiler, button, status } = await mountProfiler(t, {
      actions,
      filter: ({ id }) => id === "calls"
    });

    assert.deepEqual([...target.children], [profiler.element]);
    assert.equal(profiler.element.recorder, stats);
    assert.equal(profiler.element.filter?.({ id: "fps", label: "", sample: () => 0 }), false);
    assert.deepEqual([button.slot, status.slot, status.hidden], ["actions", "actions", true]);
    assert.deepEqual([button.textContent, button.icon, button.pressed], ["Record", "record", false]);

    profiler.dispose();
    assert.equal(target.childElementCount + actions.childElementCount, 0);
  });

  test("records from its button, showing the elapsed time and samples", async(t) => {
    const recorded: Capture[] = [];
    const changes: boolean[] = [];
    const { profiler, button, status, flush } = await mountProfiler(t, {
      onCapture: (capture) => recorded.push(capture),
      onRecordingChange: (recording) => changes.push(recording)
    });

    button.click();
    flush();
    flush();
    assert.equal(profiler.recording, true);
    assert.deepEqual([button.textContent, button.icon, button.pressed], ["Stop", "stop", true]);
    assert.deepEqual([status.hidden, status.textContent], [false, "0:00 · 2 samples"]);

    button.click();
    assert.equal(profiler.recording, false);
    assert.deepEqual([button.textContent, status.hidden], ["Record", true]);
    assert.deepEqual(changes, [true, false]);
    assert.deepEqual(recorded.map((capture) => capture.samples.length), [2]);
  });

  for (const [title, processName] of [["My game", "My game"], ["", "JollyPixel"]]) {
    test(`downloads a recording as a "${processName}" trace from a page titled "${title}"`, async(t) => {
      stubProperty(t, document, "title", title);
      const blobs: Blob[] = [];
      t.mock.method(URL, "createObjectURL", (blob: Blob) => {
        blobs.push(blob);

        return "about:blank";
      });
      t.mock.method(HTMLAnchorElement.prototype, "click", () => undefined);
      const { button } = await mountProfiler(t);
      button.click();
      button.click();

      assert.ok((await blobs[0].text()).includes(processName));
    });
  }

  test("follows a recording started elsewhere, and leaves it running once disposed", async(t) => {
    const changes: boolean[] = [];
    const { captures, profiler, button } = await mountProfiler(t, {
      onRecordingChange: (recording) => changes.push(recording)
    });

    captures.start();
    assert.equal(profiler.recording, true);
    assert.equal(button.textContent, "Stop");
    profiler.dispose();
    assert.equal(captures.recording, true);
    captures.stop();
    assert.deepEqual(changes, [true]);
  });

  test("draws the recorder history only while it is rendered", async(t) => {
    const { target, profiler: { element }, flush } = await mountProfiler(t);
    async function drawnSamples(): Promise<number> {
      flush();
      await element.updateComplete;
      const points = element.shadowRoot?.querySelector("polyline[data-metric=calls]")?.getAttribute("points");

      return points ? points.split(" ").length : 0;
    }
    await element.updateComplete;

    target.style.display = "none";
    assert.equal(await drawnSamples(), 0);
    target.style.display = "";
    assert.equal(await drawnSamples(), 2);
  });
});
