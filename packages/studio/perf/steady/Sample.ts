// Import Third-party Dependencies
import type {
  FramePacing,
  GcPauses,
  MemoryRecording,
  PageRecording
} from "@jolly-pixel/cdp";

// Import Internal Dependencies
import {
  processLoad,
  type ProcessLoad
} from "../common/processLoad.ts";
import type { ViewportScenario } from "./Viewport.ts";
import {
  longFramesWithin,
  type ProbeSnapshot
} from "../studio/pageProbe.ts";
import { round1 } from "../report/round1.ts";
import type { StudioMode } from "../studio/StudioPage.ts";

export interface SteadyMemory {
  allocatedMBPerSecond: number;
  allocatedKBPerFrame: number;
  minorGc: GcPauses;
  majorGc: GcPauses;
  heapProfileFile: string;
}

export interface SteadyMeasurement {
  round: number;
  editor: string;
  mode: StudioMode;
  scenario: ViewportScenario;
  scale: number;
  elapsedMs: number;
  heapGrowthMB: number;
  taskMsPerSecond: number;
  scriptMsPerSecond: number;
  frames: number;
  worstFrameMs: number;
  longFrames: number;
  longFramesMs: number;
  renders: number;
  wakes: number;
  idleMs: number;
  memory?: SteadyMemory;
  processes?: ProcessLoad;
}

export type SteadyContext = Pick<
  SteadyMeasurement,
  "round" | "editor" | "mode" | "scenario" | "scale"
>;

export interface SteadySampleData {
  recording: PageRecording;
  pacing: FramePacing;
  probes: Iterable<ProbeSnapshot>;
}

export class SteadySample {
  readonly #data: SteadySampleData;

  constructor(
    data: SteadySampleData
  ) {
    this.#data = data;
  }

  toMeasurement(
    context: SteadyContext
  ): SteadyMeasurement {
    const { recording: { metrics, memory, processes }, pacing, probes } = this.#data;
    const seconds = pacing.elapsedMs / 1000;
    const longFrames = longFramesWithin(probes, pacing.startedAt, pacing.endedAt);

    return {
      ...context,
      elapsedMs: pacing.elapsedMs,
      heapGrowthMB: round1(metrics.change("JSHeapUsedSize") / 1e6),
      taskMsPerSecond: Math.round(metrics.change("TaskDuration") * 1000 / seconds),
      scriptMsPerSecond: Math.round(metrics.change("ScriptDuration") * 1000 / seconds),
      frames: pacing.frames,
      worstFrameMs: pacing.worstMs,
      longFrames: longFrames.length,
      longFramesMs: Math.round(longFrames.reduce((total, { duration }) => total + duration, 0)),
      renders: pacing.renders,
      wakes: pacing.wakes,
      idleMs: pacing.idleMs,
      memory: memory === undefined ? undefined : steadyMemory(memory, pacing),
      processes: processLoad(processes)
    };
  }
}

function steadyMemory(
  memory: MemoryRecording,
  pacing: FramePacing
): SteadyMemory {
  const { allocatedBytes, gc, heapProfileFile } = memory;

  return {
    allocatedMBPerSecond: round1(allocatedBytes / 1e6 / (pacing.elapsedMs / 1000)),
    allocatedKBPerFrame: round1(allocatedBytes / 1024 / Math.max(1, pacing.frames)),
    minorGc: gc.minor,
    majorGc: gc.major,
    heapProfileFile
  };
}
