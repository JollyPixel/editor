// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { StatsRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { RenderPassFrame } from "../../../src/runtime/passes/PassInspector.ts";
import { recordPassMetrics } from "../../../src/runtime/passes/recordPassMetrics.ts";
import { PASS_TRACK } from "../../../src/runtime/passes/recordPassSpans.ts";

class FakeClock {
  time = 0;

  readonly now = (): number => this.time;
}

describe("recordPassMetrics", () => {
  class FakePasses {
    readonly listeners = new Set<(frame: RenderPassFrame) => void>();
    readonly activeListeners = new Set<(active: boolean) => void>();

    subscribe(
      listener: (frame: RenderPassFrame) => void
    ): () => void {
      this.listeners.add(listener);

      return () => this.listeners.delete(listener);
    }

    subscribeActive(
      listener: (active: boolean) => void
    ): () => void {
      this.activeListeners.add(listener);

      return () => this.activeListeners.delete(listener);
    }

    deactivate(): void {
      for (const listener of this.activeListeners) {
        listener(false);
      }
    }

    render(
      ...passes: [name: string, selfTime: number, gpu?: number][]
    ): void {
      const frame: RenderPassFrame = {
        passes: passes.map(([name, selfTime, gpu]) => {
          return { name, kind: "render", start: 0, duration: selfTime, selfTime, gpu: gpu ?? null };
        })
      };
      for (const listener of this.listeners) {
        listener(frame);
      }
    }
  }

  function setup() {
    const clock = new FakeClock();
    const stats = new StatsRecorder({ performance: clock, refreshInterval: 100 });
    const passes = new FakePasses();
    const release = recordPassMetrics(passes, stats);
    function flush(): void {
      stats.begin();
      clock.time += 100;
      stats.end();
    }

    return { stats, passes, release, flush };
  }

  function passMetrics(
    stats: StatsRecorder
  ): string[] {
    return stats.definitions
      .filter((definition) => definition.group === PASS_TRACK)
      .map((definition) => definition.label);
  }

  it("sums exclusive draws across passes before averaging frames", () => {
    const { stats, passes, release, flush } = setup();

    for (const listener of passes.listeners) {
      for (const draws of [[3, 1], [2]]) {
        listener({
          passes: draws.map((count) => {
            return {
              name: "Scene",
              kind: "render",
              start: 0,
              duration: 1,
              selfTime: 1,
              gpu: null,
              stats: { voxelDrawCalls: count }
            };
          })
        });
      }
    }
    flush();

    assert.equal(stats.snapshot().voxelDrawCalls, 3);

    passes.deactivate();
    assert.equal(stats.definitions.some(({ id }) => id === "voxelDrawCalls"), false);
    release();
  });

  it("adds one metric per pass, averaging its costlier time per frame", () => {
    const { stats, passes, release, flush } = setup();

    passes.render(["Scene", 2], ["Shadow", 1], ["Shadow", 1]);
    passes.render(["Scene", 4, 6], ["Shadow", 1]);
    flush();

    assert.deepEqual(passMetrics(stats), ["Scene", "Shadow"]);
    assert.deepEqual(stats.definitions.find((definition) => definition.label === "Scene")?.unit, "ms");
    assert.equal(stats.snapshot()["pass:render:Scene"], 4);
    assert.equal(stats.snapshot()["pass:render:Shadow"], 1.5);
    release();
    assert.deepEqual(passMetrics(stats), []);
  });

  it("drops a pass absent for sixty frames, and every pass once the passes stop", () => {
    const { stats, passes, release } = setup();

    passes.render(["Bloom", 1], ["Scene", 1]);
    for (let frame = 0; frame < 59; frame++) {
      passes.render(["Scene", 1]);
    }
    assert.deepEqual(passMetrics(stats), ["Bloom", "Scene"]);
    passes.render(["Scene", 1]);
    assert.deepEqual(passMetrics(stats), ["Scene"]);

    passes.deactivate();
    assert.deepEqual(passMetrics(stats), []);
    release();
  });
});
