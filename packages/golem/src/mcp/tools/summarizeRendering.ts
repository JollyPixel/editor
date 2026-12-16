// Import Third-party Dependencies
import type { CaptureSpan } from "@jolly-pixel/profiler";

// CONSTANTS
const kDrawCounters = [
  "drawCalls",
  "voxelDrawCalls",
  "voxelIndirectDraws",
  "batchedDrawCalls",
  "instancedDrawCalls",
  "outputDrawCalls",
  "otherDrawCalls",
  "transparentDrawCalls",
  "shadowDrawCalls"
];

interface PassTotals {
  name: string;
  camera?: string | number;
  targetWidth?: number | string;
  targetHeight?: number | string;
  targetSamples?: number | string;
  runs: number;
  gpuRuns: number;
  gpuMs: number;
  draws: Record<string, number>;
}

export function summarizeRendering(
  spans: Iterable<CaptureSpan>
) {
  const passes = new Map<string, PassTotals>();

  let frames = 0;
  let calls = 0;
  let remainder = 0;
  let mismatches = 0;
  let settings;

  for (const { track, name, args } of spans) {
    if (track !== "Passes" || typeof args?.frame !== "number") {
      continue;
    }

    if (typeof args.frameDrawCalls === "number") {
      frames++;
      calls += args.frameDrawCalls;

      const unattributed = Number(args.unattributedDrawCalls);
      remainder += unattributed;
      if (unattributed < 0) {
        mismatches++;
      }

      settings = {
        backend: args.backend,
        width: args.width,
        height: args.height,
        samples: args.samples,
        pixelRatio: args.pixelRatio,
        pipelineCount: args.pipelineCount,
        gpuRequested: args.gpuRequested,
        gpuStatus: args.gpuStatus
      };
    }

    const { camera, targetWidth, targetHeight, targetSamples } = args;
    const key = JSON.stringify([name, camera, targetWidth, targetHeight, targetSamples]);
    let pass = passes.get(key);
    if (!pass) {
      pass = {
        name,
        camera,
        targetWidth,
        targetHeight,
        targetSamples,
        runs: 0,
        gpuRuns: 0,
        gpuMs: 0,
        draws: {}
      };
      passes.set(key, pass);
    }

    pass.runs++;
    if (typeof args.gpu === "number") {
      pass.gpuRuns++;
      pass.gpuMs += args.gpu;
    }

    for (const id of kDrawCounters) {
      if (typeof args[id] === "number") {
        pass.draws[id] = (pass.draws[id] ?? 0) + args[id];
      }
    }
  }

  if (frames === 0) {
    return undefined;
  }

  return {
    frames,
    settings,
    callsPerFrame: calls / frames,
    unattributedPerFrame: remainder / frames,
    mismatches,
    passes: Array.from(passes.values(), (pass) => {
      const { gpuMs, draws, ...details } = pass;

      return {
        ...details,
        gpuMsPerRun: pass.gpuRuns === 0 ? null : gpuMs / pass.gpuRuns,
        drawsPerFrame: Object.fromEntries(
          Object.entries(draws).map(([id, count]) => [id, count / frames])
        )
      };
    })
  };
}
