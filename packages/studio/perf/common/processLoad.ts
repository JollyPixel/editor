// Import Third-party Dependencies
import type { ProcessUsageRecording } from "@jolly-pixel/cdp";

// Import Internal Dependencies
import { round1 } from "../report/round1.ts";

// CONSTANTS
const kNamedProcesses = new Set(["browser", "renderer", "GPU"]);

export interface ProcessLoad {
  rendererCpu: number;
  gpuProcessCpu: number;
  browserCpu: number;
  otherCpu: number;
  gpu3d: number | undefined;
  gpuAll: number | undefined;
}

export type ProcessLoadColumn = readonly [
  title: string,
  pick: (load: ProcessLoad) => number | undefined
];

export const PROCESS_LOAD_COLUMNS: readonly ProcessLoadColumn[] = [
  ["renderer CPU %", (load) => load.rendererCpu],
  ["GPU process CPU %", (load) => load.gpuProcessCpu],
  ["browser CPU %", (load) => load.browserCpu],
  ["GPU 3D %", (load) => load.gpu3d],
  ["GPU all engines %", (load) => load.gpuAll]
];

export function processLoad(
  recording: ProcessUsageRecording | undefined
): ProcessLoad | undefined {
  if (recording === undefined) {
    return undefined;
  }
  const { elapsedMs, cpuMs, gpu } = recording;
  const otherMs = Object.entries(cpuMs)
    .filter(([type]) => !kNamedProcesses.has(type))
    .reduce((total, [, ms]) => total + ms, 0);

  return {
    rendererCpu: percent(cpuMs.renderer ?? 0, elapsedMs),
    gpuProcessCpu: percent(cpuMs.GPU ?? 0, elapsedMs),
    browserCpu: percent(cpuMs.browser ?? 0, elapsedMs),
    otherCpu: percent(otherMs, elapsedMs),
    gpu3d: gpu === null ? undefined : percent(gpu.busyMs["3D"] ?? 0, gpu.windowMs),
    gpuAll: gpu === null ?
      undefined :
      percent(Object.values(gpu.busyMs).reduce((total, ms) => total + ms, 0), gpu.windowMs)
  };
}

export function describeProcessLoad(
  load: ProcessLoad | undefined
): string {
  if (load === undefined) {
    return "";
  }

  return `cpu r${load.rendererCpu}% g${load.gpuProcessCpu}% b${load.browserCpu}% gpu ${load.gpu3d ?? "?"}%`;
}

function percent(
  ms: number,
  windowMs: number
): number {
  return round1((ms * 100) / windowMs);
}
