// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  PassInspector,
  type RenderPassFrame,
  type TimestampSource
} from "../../../src/runtime/passes/PassInspector.ts";
import { RenderPasses } from "../../../src/runtime/passes/RenderPasses.ts";
import { recordPassSpans } from "../../../src/runtime/passes/recordPassSpans.ts";

class FakeTimestamps implements TimestampSource {
  tracksTimestamps: boolean;
  readonly values = new Map<string, number>();
  resolves = 0;

  constructor(
    tracksTimestamps: boolean
  ) {
    this.tracksTimestamps = tracksTimestamps;
  }

  resolve(): Promise<void> {
    this.resolves++;

    return Promise.resolve();
  }

  read(
    uid: string
  ): number | null {
    return this.values.get(uid) ?? null;
  }
}

class FakeClock {
  time = 0;

  readonly now = (): number => this.time;
}

function scene(
  name = ""
): THREE.Scene {
  const result = new THREE.Scene();
  result.name = name;

  return result;
}

function camera(
  name = ""
): THREE.Camera {
  const result = new THREE.PerspectiveCamera();
  result.name = name;

  return result;
}

function renderFrame(
  inspector: PassInspector,
  clock: FakeClock,
  frame: number
): void {
  inspector.begin();
  clock.time += 1;
  inspector.beginRender(`1:f${frame}`, scene(), camera("Main"));
  clock.time += 2;
  inspector.beginRender(`2:f${frame}`, scene("Shadow"), camera());
  clock.time += 3;
  inspector.finishRender();
  clock.time += 1;
  inspector.finishRender();
  inspector.finish();
}

describe("PassInspector", () => {
  it("times nested passes on the CPU, reporting each at once without timestamps", () => {
    const clock = new FakeClock();
    const frames: RenderPassFrame[] = [];
    const inspector = new PassInspector(new FakeTimestamps(false), (frame) => frames.push(frame), clock.now);

    renderFrame(inspector, clock, 4);

    assert.deepEqual(frames, [{
      passes: [
        { name: "Scene (Main)", kind: "render", start: 1, duration: 6, selfTime: 3, gpu: null },
        { name: "Shadow", kind: "render", start: 3, duration: 3, selfTime: 3, gpu: null }
      ]
    }]);
  });

  it("waits for the GPU timestamps of a frame before reporting it", async() => {
    const clock = new FakeClock();
    const timestamps = new FakeTimestamps(true);
    const frames: RenderPassFrame[] = [];
    const inspector = new PassInspector(timestamps, (frame) => frames.push(frame), clock.now);

    renderFrame(inspector, clock, 7);
    await setImmediate();
    assert.equal(frames.length, 0);

    timestamps.values.set("1:f7", 1.5);
    timestamps.values.set("2:f7", 0.5);
    renderFrame(inspector, clock, 8);
    await setImmediate();

    assert.equal(frames.length, 1);
    assert.deepEqual(frames[0].passes.map((pass) => pass.gpu), [1.5, 0.5]);
  });

  it("reports frames still waiting after eight newer ones without GPU times", () => {
    const clock = new FakeClock();
    const frames: RenderPassFrame[] = [];
    const inspector = new PassInspector(new FakeTimestamps(true), (frame) => frames.push(frame), clock.now);

    for (let frame = 0; frame < 9; frame++) {
      renderFrame(inspector, clock, frame);
    }

    assert.equal(frames.length, 1);
    assert.equal(frames[0].passes[0].gpu, null);
  });

  it("ignores passes outside a frame and frames without passes", () => {
    const frames: RenderPassFrame[] = [];
    const inspector = new PassInspector(new FakeTimestamps(false), (frame) => frames.push(frame));

    inspector.beginRender("1:f1", scene(), camera());
    inspector.finishRender();
    inspector.begin();
    inspector.finish();

    assert.equal(frames.length, 0);
  });
});

describe("RenderPasses", () => {
  function setup(
    window?: number
  ) {
    const original = new THREE.InspectorBase();
    const renderer = { inspector: original };
    const passes = new RenderPasses(
      renderer as unknown as THREE.WebGPURenderer,
      { window, timestamps: new FakeTimestamps(false) }
    );

    return { original, renderer, passes };
  }

  it("installs its inspector while retained and restores the previous one", () => {
    const { original, renderer, passes } = setup();
    const changes: boolean[] = [];
    passes.subscribeActive((active) => changes.push(active));

    const first = passes.retain();
    const second = passes.retain();
    assert.ok(renderer.inspector instanceof PassInspector);
    first();
    first();
    assert.equal(passes.active, true);
    second();

    assert.equal(passes.active, false);
    assert.equal(renderer.inspector, original);
    assert.deepEqual(changes, [true, false]);
  });

  it("averages passes per frame over its window, costliest first", async() => {
    const timestamps = new FakeTimestamps(true);
    const renderer = { inspector: new THREE.InspectorBase() };
    const passes = new RenderPasses(renderer as unknown as THREE.WebGPURenderer, { window: 2, timestamps });
    passes.retain();
    const { inspector } = renderer;
    assert.ok(inspector instanceof PassInspector);
    const particles = { name: "Particles" } as THREE.ComputeNode;

    for (let frame = 0; frame < 3; frame++) {
      timestamps.values.set(`1:f${frame}`, 1 + frame);
      timestamps.values.set(`c:2:f${frame}`, 5);
      inspector.begin();
      inspector.beginRender(`1:f${frame}`, scene("Small"), camera());
      inspector.finishRender();
      inspector.beginCompute(`c:2:f${frame}`, particles);
      inspector.finishCompute();
      inspector.finish();
      await setImmediate();
    }

    assert.equal(passes.gpuTimed, true);
    assert.deepEqual(passes.timings().map((timing) => [timing.name, timing.kind, timing.count, timing.gpu]), [
      ["Particles", "compute", 1, 5],
      ["Small", "render", 1, 2.5]
    ]);
  });
});

describe("recordPassSpans", () => {
  it("adds nested pass spans while a capture records", () => {
    const original = new THREE.InspectorBase();
    const renderer = { inspector: original };
    const passes = new RenderPasses(
      renderer as unknown as THREE.WebGPURenderer,
      { timestamps: new FakeTimestamps(false) }
    );
    const clock = { now: () => 10, epoch: () => 0 };
    const captures = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });
    const release = recordPassSpans(passes, captures);
    assert.equal(passes.active, false);

    captures.start({ origin: 0 });
    assert.ok(renderer.inspector instanceof PassInspector);
    renderFrame(renderer.inspector, new FakeClock(), 1);
    const capture = captures.stop();

    assert.equal(passes.active, false);
    assert.deepEqual(capture.spans.map((span) => [span.name, span.track, span.args?.kind]), [
      ["Scene (Main)", "Passes", "render"],
      ["Shadow", "Passes", "render"]
    ]);
    release();
  });
});
