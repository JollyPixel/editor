// Import Third-party Dependencies
import type { CaptureRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  BROWSER_TIMING_ENTRIES,
  parseLongFrame,
  parseMeasure,
  type TimingEntries
} from "./TimingEntries.ts";

// CONSTANTS
export const LONG_FRAME_TRACK = "Long frames";
export const USER_TIMING_TRACK = "User Timing";

export function recordTimingSpans(
  captures: CaptureRecorder,
  entries: TimingEntries = BROWSER_TIMING_ENTRIES
): () => void {
  return captures.whileRecording(() => {
    const release: (() => void)[] = [];
    if (entries.supports("long-animation-frame")) {
      release.push(entries.observe(
        "long-animation-frame",
        (values) => addLongFrames(captures, values)
      ));
    }
    if (entries.supports("measure")) {
      release.push(entries.observe(
        "measure",
        (values) => addMeasures(captures, values)
      ));
    }

    return () => {
      for (const stop of release) {
        stop();
      }
    };
  });
}

function addLongFrames(
  captures: CaptureRecorder,
  values: readonly unknown[]
): void {
  for (const value of values) {
    const frame = parseLongFrame(value);
    if (frame === null) {
      continue;
    }

    captures.span({
      name: "Long frame",
      track: LONG_FRAME_TRACK,
      start: frame.start,
      duration: frame.duration,
      args: { blocking: frame.blockingDuration }
    });
    for (const script of frame.scripts) {
      captures.span({
        name: script.name,
        track: LONG_FRAME_TRACK,
        start: script.start,
        duration: script.duration,
        args: {
          invoker: script.invokerType,
          source: script.source
        }
      });
    }
  }
}

function addMeasures(
  captures: CaptureRecorder,
  values: readonly unknown[]
): void {
  for (const value of values) {
    const measure = parseMeasure(value);
    if (measure !== null) {
      captures.span({
        name: measure.name,
        track: USER_TIMING_TRACK,
        start: measure.start,
        duration: measure.duration
      });
    }
  }
}
