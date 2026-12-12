// Import Internal Dependencies
import type {
  Capture,
  CaptureMetric,
  CaptureSpanArgs
} from "./Capture.ts";
import type { StatsFrame } from "../metrics/StatsFeed.ts";

// CONSTANTS
const kMicrosecondsPerMillisecond = 1000;
const kTracePid = 1;
const kCounterTid = 1;
const kCounterThread = "Metrics";
const kFrameThread = "Frames";
const kFrameName = "Frame";

export type ChromeTraceEvent =
  | {
    name: string;
    ph: "C";
    ts: number;
    pid: number;
    tid: number;
    args: Record<string, number>;
  }
  | {
    name: string;
    ph: "X";
    ts: number;
    dur: number;
    pid: number;
    tid: number;
    args?: CaptureSpanArgs;
  }
  | {
    name: "process_name" | "thread_name";
    ph: "M";
    pid: number;
    tid: number;
    args: { name: string; };
  };

type ChromeCompleteEvent = Extract<ChromeTraceEvent, { ph: "X"; }>;

export interface ChromeTrace {
  traceEvents: ChromeTraceEvent[];
  displayTimeUnit: "ms";
}

export function toChromeTrace(
  capture: Capture,
  processName: string
): ChromeTrace {
  const traceEvents: ChromeTraceEvent[] = [
    {
      name: "process_name",
      ph: "M",
      pid: kTracePid,
      tid: kCounterTid,
      args: { name: processName }
    }
  ];
  if (capture.samples.length > 0) {
    traceEvents.push(threadName(kCounterTid, kCounterThread));
  }
  for (const sample of capture.samples) {
    const ts = microseconds(sample.time);
    for (const metric of capture.metrics) {
      const value = sample.values[metric.id];
      if (value === undefined) {
        continue;
      }

      traceEvents.push({
        name: counterName(metric),
        ph: "C",
        ts,
        pid: kTracePid,
        tid: kCounterTid,
        args: { [metric.unit ?? "value"]: value }
      });
    }
  }

  const threads = new Map<string, number>();
  function thread(
    name: string
  ): number {
    let tid = threads.get(name);
    if (tid === undefined) {
      tid = kCounterTid + threads.size + 1;
      threads.set(name, tid);
      traceEvents.push(threadName(tid, name));
    }

    return tid;
  }

  for (const frame of capture.frames) {
    traceEvents.push(complete(kFrameName, thread(kFrameThread), frame));
  }
  for (const span of capture.spans) {
    traceEvents.push({
      ...complete(span.name, thread(span.track), span),
      args: span.args
    });
  }

  return {
    traceEvents,
    displayTimeUnit: "ms"
  };
}

function complete(
  name: string,
  tid: number,
  interval: StatsFrame
): ChromeCompleteEvent {
  return {
    name,
    ph: "X",
    ts: microseconds(interval.start),
    dur: microseconds(interval.duration),
    pid: kTracePid,
    tid
  };
}

function threadName(
  tid: number,
  name: string
): ChromeTraceEvent {
  return {
    name: "thread_name",
    ph: "M",
    pid: kTracePid,
    tid,
    args: { name }
  };
}

function microseconds(
  milliseconds: number
): number {
  return Math.round(milliseconds * kMicrosecondsPerMillisecond);
}

function counterName(
  metric: CaptureMetric
): string {
  return metric.group === undefined ?
    metric.label :
    `${metric.group} / ${metric.label}`;
}
