// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder,
  type Capture
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  Profiler,
  type ProfilerOptions
} from "../../src/metrics/Profiler.ts";

function standaloneProfiler(
  options: ProfilerOptions
): Profiler {
  const recorder = new StatsRecorder();

  return new Profiler(recorder, new CaptureRecorder(recorder), options);
}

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

function callsSamples(
  profiler: Profiler
): number {
  const line = profiler.element.shadowRoot?.querySelector("polyline[data-metric=\"calls\"]");
  const points = line?.getAttribute("points") ?? "";

  return points === "" ? 0 : points.split(" ").length;
}

function recordingStatus(
  root: ParentNode
): HTMLElement {
  const status = root.querySelector<HTMLElement>("[role=\"status\"]");
  assert.ok(status);

  return status;
}

describe("Profiler", () => {
  it("fills a target pane with the board and a Record action", () => {
    const recorder = new StatsRecorder();
    const target = document.createElement("div");

    const profiler = new Profiler(recorder, new CaptureRecorder(recorder), { target });

    assert.strictEqual(target.querySelector("jolly-stats-board"), profiler.element);
    assert.equal(profiler.element.recorder, recorder);
    assert.equal(recordButton(target).slot, "actions");
    assert.equal(recordingStatus(target).slot, "actions");

    profiler.dispose();
    assert.equal(target.childElementCount, 0);
  });

  it("puts the Record action and its status in the actions element", () => {
    const target = document.createElement("div");
    const actions = document.createElement("div");

    const profiler = standaloneProfiler({ target, actions });

    assert.ok(target.querySelector("jolly-stats-board"));
    assert.equal(target.querySelector("jolly-button"), null);
    assert.equal(recordButton(actions).textContent, "Record");
    assert.equal(recordButton(actions).icon, "record");
    assert.equal(recordingStatus(actions).hidden, true);

    profiler.dispose();
    assert.equal(actions.childElementCount, 0);
  });

  it("shows the elapsed time and samples while recording", () => {
    const { recorder, flush } = steppedRecorder();
    const target = document.createElement("div");
    const changes: boolean[] = [];
    const profiler = new Profiler(recorder, new CaptureRecorder(recorder), {
      target,
      onCapture: () => undefined,
      onRecordingChange: (recording) => changes.push(recording)
    });
    const button = recordButton(target);
    const status = recordingStatus(target);

    button.click();
    flush();
    flush();
    assert.equal(button.textContent, "Stop");
    assert.equal(button.icon, "stop");
    assert.equal(status.hidden, false);
    assert.match(status.textContent ?? "", /^0:00 · 2 samples$/);

    button.click();
    assert.equal(status.hidden, true);
    assert.deepEqual(changes, [true, false]);
    profiler.dispose();
  });

  it("follows a shared capture recorder started elsewhere, and leaves it running once disposed", () => {
    const recorder = new StatsRecorder();
    const captures = new CaptureRecorder(recorder);
    const target = document.createElement("div");
    const changes: boolean[] = [];
    const profiler = new Profiler(recorder, captures, {
      target,
      onRecordingChange: (recording) => changes.push(recording)
    });

    captures.start();
    assert.equal(profiler.recording, true);
    assert.equal(recordButton(target).textContent, "Stop");

    profiler.dispose();
    assert.equal(captures.recording, true);
    captures.stop();
    assert.deepEqual(changes, [true]);
  });

  it("hands each stopped recording to onCapture", () => {
    const captures: Capture[] = [];
    const target = document.createElement("div");
    const profiler = standaloneProfiler({
      target,
      onCapture: (capture) => captures.push(capture)
    });
    const button = recordButton(target);

    button.click();
    assert.equal(profiler.recording, true);
    assert.equal(button.textContent, "Stop");
    button.click();

    assert.equal(profiler.recording, false);
    assert.equal(button.textContent, "Record");
    assert.equal(captures.length, 1);
    profiler.dispose();
  });

  it("draws the recorder history, advancing when a value repeats", async() => {
    const { recorder, flush } = steppedRecorder();
    const target = document.createElement("div");
    document.body.append(target);
    const profiler = new Profiler(recorder, new CaptureRecorder(recorder), { target });

    flush();
    flush();
    await profiler.element.updateComplete;

    assert.equal(callsSamples(profiler), 2);
    profiler.dispose();
    target.remove();
  });

  it("redraws only while it is rendered", async() => {
    const { recorder, flush } = steppedRecorder();
    const target = document.createElement("div");
    document.body.append(target);
    const profiler = new Profiler(recorder, new CaptureRecorder(recorder), { target });
    await profiler.element.updateComplete;

    target.style.display = "none";
    flush();
    await profiler.element.updateComplete;
    assert.equal(callsSamples(profiler), 0);

    target.style.display = "";
    flush();
    await profiler.element.updateComplete;
    assert.equal(callsSamples(profiler), 2);
    profiler.dispose();
    target.remove();
  });
});
