// Import Third-party Dependencies
import type { CaptureRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { RenderPasses } from "./RenderPasses.ts";

// CONSTANTS
export const PASS_TRACK = "Passes";

export function recordPassSpans(
  passes: RenderPasses,
  captures: CaptureRecorder
): () => void {
  return captures.whileRecording(() => {
    const release = passes.retain();
    const unsubscribe = passes.subscribe((frame) => {
      for (const pass of frame.passes) {
        captures.span({
          name: pass.name,
          track: PASS_TRACK,
          start: pass.start,
          duration: pass.duration,
          args: {
            ...pass.stats,
            kind: pass.kind,
            ...(pass.gpu === null ? {} : { gpu: pass.gpu })
          }
        });
      }
    });

    return () => {
      unsubscribe();
      release();
    };
  });
}
