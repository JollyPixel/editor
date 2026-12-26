// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { StatsRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type {
  RenderPass,
  RenderPassFrame
} from "../../../src/runtime/passes/PassInspector.ts";
import { recordPassMetrics } from "../../../src/runtime/passes/recordPassMetrics.ts";
import { PASS_TRACK } from "../../../src/runtime/passes/recordPassSpans.ts";

describe("recordPassMetrics", () => {
  function setup() {
    let time = 0;
    const stats = new StatsRecorder({
      performance: { now: () => time },
      refreshInterval: 100
    });
    const listeners = new Set<(frame: RenderPassFrame) => void>();
    const activeListeners = new Set<(active: boolean) => void>();
    const release = recordPassMetrics({
      subscribe: (listener) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      },
      subscribeActive: (listener) => {
        activeListeners.add(listener);

        return () => activeListeners.delete(listener);
      }
    }, stats);

    return {
      stats,
      release,
      listeners,
      deactivate: () => activeListeners.forEach((listener) => listener(false)),
      render(
        ...passes: [name: string, selfTime: number, gpu?: number | null, stats?: RenderPass["stats"]][]
      ): void {
        const frame: RenderPassFrame = {
          passes: passes.map(([name, selfTime, gpu = null, counters]) => {
            return { name, kind: "render", start: 0, duration: selfTime, selfTime, gpu, stats: counters };
          })
        };
        listeners.forEach((listener) => listener(frame));
      },
      flush(): Readonly<Record<string, number>> {
        stats.begin();
        time += 100;
        stats.end();

        return stats.snapshot();
      },
      labels: () => stats.definitions
        .filter((definition) => definition.group === PASS_TRACK)
        .map(({ label, unit }) => `${label} ${unit}`)
    };
  }

  it("averages the costlier time and the summed draws of each pass per frame", () => {
    const { stats, release, listeners, render, flush, labels } = setup();
    render(
      ["Scene", 2, null, { voxelDrawCalls: 3 }],
      ["Shadow", 1, null, { voxelDrawCalls: 1 }],
      ["Shadow", 1]
    );
    render(["Scene", 4, 6, { voxelDrawCalls: 2 }], ["Shadow", 1]);
    const snapshot = flush();

    assert.deepEqual(labels(), ["Scene ms", "Shadow ms"]);
    assert.equal(snapshot["pass:render:Scene"], 4);
    assert.equal(snapshot["pass:render:Shadow"], 1.5);
    assert.equal(snapshot.voxelDrawCalls, 3);
    release();
    assert.deepEqual(labels(), []);
    assert.equal(stats.definitions.some(({ id }) => id === "voxelDrawCalls"), false);
    assert.equal(listeners.size, 0);
  });

  it("drops a pass absent for sixty frames, and every pass once the passes stop", () => {
    const { deactivate, render, labels } = setup();
    render(["Bloom", 1], ["Scene", 1]);
    for (let frame = 0; frame < 59; frame++) {
      render(["Scene", 1]);
    }
    assert.deepEqual(labels(), ["Bloom ms", "Scene ms"]);
    render(["Scene", 1]);
    assert.deepEqual(labels(), ["Scene ms"]);

    deactivate();
    assert.deepEqual(labels(), []);
  });
});
