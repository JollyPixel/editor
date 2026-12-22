// Import Third-party Dependencies
import type {
  Capture,
  CaptureSpan,
  StatsFrame
} from "@jolly-pixel/profiler";

// CONSTANTS
const kNestingTolerance = 1e-6;

export interface TimelineBox {
  readonly span: CaptureSpan;
  readonly depth: number;
  /**
   * Fractions of the frame, clipped to it.
   */
  readonly left: number;
  readonly width: number;
}

export interface TimelineLane {
  readonly track: string;
  readonly rows: number;
  readonly boxes: readonly TimelineBox[];
}

export function slowestFrame(
  frames: readonly StatsFrame[]
): number {
  let slowest = -1;
  for (let index = 0; index < frames.length; index++) {
    if (slowest === -1 || frames[index].duration > frames[slowest].duration) {
      slowest = index;
    }
  }

  return slowest;
}

export function frameLanes(
  capture: Capture,
  frame: StatsFrame
): TimelineLane[] {
  const end = frame.start + frame.duration;
  const tracks = new Map<string, CaptureSpan[]>();
  for (const span of capture.spans) {
    if (span.start < end && span.start + span.duration > frame.start) {
      const spans = tracks.get(span.track) ?? [];
      spans.push(span);
      tracks.set(span.track, spans);
    }
  }

  return [...tracks].map(([track, spans]) => {
    const depths = nestingDepths(spans);
    const boxes = spans.map((span, index) => {
      const left = Math.max(span.start, frame.start);
      const right = Math.min(span.start + span.duration, end);

      return {
        span,
        depth: depths[index],
        left: frame.duration > 0 ? (left - frame.start) / frame.duration : 0,
        width: frame.duration > 0 ? (right - left) / frame.duration : 1
      };
    });

    return {
      track,
      rows: Math.max(...depths) + 1,
      boxes
    };
  });
}

function nestingDepths(
  spans: readonly CaptureSpan[]
): number[] {
  const depths = spans.map(() => 0);
  const order = spans
    .map((_, index) => index)
    .toSorted((left, right) => spans[left].start - spans[right].start ||
      spans[right].duration - spans[left].duration ||
      left - right);
  const open: number[] = [];
  for (const index of order) {
    const { start, duration } = spans[index];
    const spanEnd = start + duration;
    while (open.length > 0) {
      const enclosing = spans[open[open.length - 1]];
      const enclosingEnd = enclosing.start + enclosing.duration;
      if (start < enclosingEnd && spanEnd <= enclosingEnd + kNestingTolerance) {
        break;
      }
      open.pop();
    }
    depths[index] = open.length;
    open.push(index);
  }

  return depths;
}
