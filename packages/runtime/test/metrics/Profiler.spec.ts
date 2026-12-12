// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  StatsRecorder,
  type Capture
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import { Profiler } from "../../src/metrics/Profiler.ts";

function recordButton(
  root: ParentNode
): HTMLElementTagNameMap["jolly-button"] {
  const button = root.querySelector("jolly-button");
  assert.ok(button);

  return button;
}

function steppedRecorder(): { recorder: StatsRecorder; flush(): void; } {
  let now = 0;
  const recorder = new StatsRecorder({
    refreshInterval: 100,
    performance: {
      now: () => now
    }
  });
  recorder.addMetric({
    id: "calls",
    label: "CALLS",
    sample: () => 12
  });

  return {
    recorder,
    flush(): void {
      now += 100;
      recorder.begin();
      recorder.end();
    }
  };
}

function callsHistory(
  profiler: Profiler
): readonly number[] | undefined {
  const graphs = profiler.element.shadowRoot?.querySelectorAll("jolly-graph") ?? [];

  return [...graphs].find((graph) => graph.label === "CALLS")?.history;
}

describe("Profiler", () => {
  it("fills a target pane with the board and a Record action", () => {
    const recorder = new StatsRecorder();
    const target = document.createElement("div");

    const profiler = new Profiler(recorder, { target });

    assert.strictEqual(target.querySelector("jolly-stats-board"), profiler.element);
    assert.equal(profiler.element.recorder, recorder);
    assert.equal(recordButton(target).slot, "actions");

    profiler.dispose();
    assert.equal(target.childElementCount, 0);
  });

  it("hands each stopped recording to onCapture", () => {
    const captures: Capture[] = [];
    const target = document.createElement("div");
    const profiler = new Profiler(new StatsRecorder(), {
      target,
      onCapture: (capture) => captures.push(capture)
    });
    const button = recordButton(target);

    button.click();
    assert.equal(profiler.recording, true);
    assert.equal(button.label, "Stop");
    button.click();

    assert.equal(profiler.recording, false);
    assert.equal(button.label, "Record");
    assert.equal(captures.length, 1);
    profiler.dispose();
  });

  it("graphs the recorder history, advancing when a value repeats", async() => {
    const { recorder, flush } = steppedRecorder();
    const target = document.createElement("div");
    document.body.append(target);
    const profiler = new Profiler(recorder, { target });

    flush();
    flush();
    await profiler.element.updateComplete;

    assert.deepEqual(callsHistory(profiler), [12, 12]);
    profiler.dispose();
    target.remove();
  });

  it("redraws only while it is rendered", async() => {
    const { recorder, flush } = steppedRecorder();
    const target = document.createElement("div");
    document.body.append(target);
    const profiler = new Profiler(recorder, { target });
    await profiler.element.updateComplete;

    target.style.display = "none";
    flush();
    await profiler.element.updateComplete;
    assert.deepEqual(callsHistory(profiler), []);

    target.style.display = "";
    flush();
    await profiler.element.updateComplete;
    assert.deepEqual(callsHistory(profiler), [12, 12]);
    profiler.dispose();
    target.remove();
  });
});
