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
import { PassInspector } from "../../../src/runtime/passes/PassInspector.ts";
import {
  RenderPasses,
  type RenderPassesOptions
} from "../../../src/runtime/passes/RenderPasses.ts";
import { recordPassSpans } from "../../../src/runtime/passes/recordPassSpans.ts";
import {
  createTimedBackend,
  named,
  renderFrame
} from "../../helpers/passes/passInspector.ts";

describe("RenderPasses", () => {
  function setup(
    options: RenderPassesOptions = {},
    backend: object = {}
  ) {
    const original = new THREE.InspectorBase();
    const renderer = { inspector: original, backend };
    const passes = new RenderPasses(renderer as unknown as THREE.WebGPURenderer, options);

    return {
      original,
      renderer,
      passes,
      inspector(): PassInspector {
        assert.ok(renderer.inspector instanceof PassInspector);

        return renderer.inspector;
      }
    };
  }

  it("installs its inspector while retained and restores the previous one", () => {
    const { original, renderer, passes, inspector } = setup();
    const changes: boolean[] = [];
    passes.subscribeActive((active) => changes.push(active));
    const first = passes.retain();
    const second = passes.retain();
    inspector();

    first();
    first();
    assert.equal(passes.active, true);
    second();
    assert.equal(passes.active, false);
    assert.equal(renderer.inspector, original);
    assert.deepEqual(changes, [true, false]);
  });

  it("averages passes per frame over its window, costliest first", async() => {
    const backend = createTimedBackend();
    const { passes, inspector } = setup({ window: 2, gpuTime: true }, backend);
    passes.retain();
    for (let frame = 0; frame < 3; frame++) {
      inspector().begin();
      inspector().beginRender(`1:f${frame}`, named(new THREE.Scene(), "Small"), new THREE.Camera());
      inspector().finishRender();
      inspector().beginCompute(`c:2:f${frame}`, { name: "Particles" } as THREE.ComputeNode);
      inspector().finishCompute();
      inspector().finish();
      const [small, particles] = backend.readbacks.slice(-2);
      small.resolve({ delta: 1 + frame });
      particles.resolve({ delta: 5 });
      await setImmediate();
    }

    assert.equal(passes.gpuTimed, true);
    assert.deepEqual(passes.timings().map(({ name, kind, count, gpu }) => [name, kind, count, gpu]), [
      ["Particles", "compute", 1, 5],
      ["Small", "render", 1, 2.5]
    ]);
  });

  it("adds nested pass spans while a capture records", () => {
    const { passes, inspector } = setup();
    const clock = { now: () => 10, epoch: () => 0 };
    const captures = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });
    const release = recordPassSpans(passes, captures);
    assert.equal(passes.active, false);
    captures.start({ origin: 0 });
    renderFrame(inspector());
    const capture = captures.stop();

    assert.equal(passes.active, false);
    assert.deepEqual(capture.spans.map((span) => [span.name, span.track, span.args?.kind]), [
      ["Scene (Main)", "Passes", "render"],
      ["Shadow", "Passes", "render"]
    ]);
    release();
  });

  it("times the GPU only when requested on a device with timestamps", () => {
    for (const [gpuTime, hasTimestamp, expected] of [
      [true, true, true],
      [true, false, false],
      [false, true, false]
    ]) {
      assert.equal(setup({ gpuTime }, { hasTimestamp }).passes.gpuTimed, expected);
    }
  });
});
