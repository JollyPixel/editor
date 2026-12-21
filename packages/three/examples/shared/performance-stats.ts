// Import Third-party Dependencies
import { StatsRecorder } from "@jolly-pixel/profiler";
import "@jolly-pixel/ui/elements/floating";
import "@jolly-pixel/ui/elements/stats";
import type * as THREE from "three/webgpu";

// CONSTANTS
const kStorageKey = "three-examples:stats";
const kWidth = 112;
const kHeight = 56;

export function mountPerformanceStats(
  scope: HTMLElement,
  { info }: THREE.WebGPURenderer
): StatsRecorder {
  const metrics: Record<string, () => number> = {
    CALLS: () => info.render.drawCalls,
    TRIS: () => info.render.triangles,
    GEOM: () => info.memory.geometries,
    TEX: () => info.memory.textures
  };
  const recorder = new StatsRecorder();
  for (const [label, sample] of Object.entries(metrics)) {
    recorder.addMetric({
      id: label.toLowerCase(),
      label,
      better: "lower",
      sample
    });
  }

  const stats = document.createElement("jolly-stats");
  stats.recorder = recorder;
  stats.storageKey = kStorageKey;
  stats.style.width = "100%";
  stats.style.height = "100%";

  const floating = document.createElement("jolly-floating");
  floating.x = 8;
  floating.y = 8;
  floating.width = kWidth;
  floating.height = kHeight;
  floating.minWidth = kWidth;
  floating.minHeight = kHeight;
  floating.storageKey = kStorageKey;
  floating.append(stats);
  scope.append(floating);

  return recorder;
}
