// Import Third-party Dependencies
import type { StatsRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { RenderPassFrame } from "./PassInspector.ts";
import type { RenderPasses } from "./RenderPasses.ts";
import {
  passCost,
  passKey
} from "./passCost.ts";
import { PASS_TRACK } from "./recordPassSpans.ts";

// CONSTANTS
const kStaleFrames = 60;

interface PassMetric {
  remove: () => void;
  absentFrames: number;
}

export type PassFrames = Pick<RenderPasses, "subscribe" | "subscribeActive">;

export function recordPassMetrics(
  passes: PassFrames,
  stats: StatsRecorder
): () => void {
  const metrics = new Map<string, PassMetric>();

  function removeAll(): void {
    for (const metric of metrics.values()) {
      metric.remove();
    }
    metrics.clear();
  }

  function record(
    frame: RenderPassFrame
  ): void {
    const costs = new Map<string, number>();
    for (const pass of frame.passes) {
      const id = `pass:${passKey(pass)}`;
      costs.set(id, (costs.get(id) ?? 0) + passCost(pass.selfTime, pass.gpu));
      if (!metrics.has(id)) {
        metrics.set(id, {
          remove: stats.addMetric({
            id,
            label: pass.name,
            group: PASS_TRACK,
            unit: "ms",
            view: "trend",
            aggregate: "average",
            better: "lower"
          }),
          absentFrames: 0
        });
      }
    }

    for (const [id, metric] of metrics) {
      const cost = costs.get(id);
      if (cost !== undefined) {
        metric.absentFrames = 0;
        stats.track(id, cost);
      }
      else if (++metric.absentFrames >= kStaleFrames) {
        metric.remove();
        metrics.delete(id);
      }
      else {
        stats.track(id, 0);
      }
    }
  }

  const release = [
    passes.subscribe(record),
    passes.subscribeActive((active) => {
      if (!active) {
        removeAll();
      }
    })
  ];

  return () => {
    for (const unsubscribe of release) {
      unsubscribe();
    }
    removeAll();
  };
}
