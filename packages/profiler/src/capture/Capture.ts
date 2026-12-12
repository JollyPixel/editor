// Import Internal Dependencies
import type { MetricUnit } from "../metrics/MetricDefinition.ts";

// CONSTANTS
const kMicrosecondsPerMillisecond = 1000;
const kTracePid = 1;
const kTraceTid = 1;

export interface CaptureMetric {
  readonly id: string;
  readonly label: string;
  readonly unit?: MetricUnit;
  readonly group?: string;
}

export interface CaptureSample {
  readonly time: number;
  readonly values: Readonly<Record<string, number>>;
}

export interface CaptureData {
  startedAt: number;
  metrics: readonly CaptureMetric[];
  samples: readonly CaptureSample[];
}

export interface CaptureJSON {
  version: 1;
  startedAt: string;
  metrics: CaptureMetric[];
  samples: CaptureSample[];
}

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
    name: "process_name";
    ph: "M";
    pid: number;
    tid: number;
    args: { name: string; };
  };

export interface ChromeTrace {
  traceEvents: ChromeTraceEvent[];
  displayTimeUnit: "ms";
}

export class Capture {
  readonly startedAt: number;
  readonly metrics: readonly CaptureMetric[];
  readonly samples: readonly CaptureSample[];

  constructor(
    data: CaptureData
  ) {
    let previous = 0;
    for (const sample of data.samples) {
      if (!Number.isFinite(sample.time) || sample.time < previous) {
        throw new Error("Capture samples must be in time order from 0");
      }
      previous = sample.time;
    }

    this.startedAt = data.startedAt;
    this.metrics = Object.freeze(data.metrics.map((metric) => Object.freeze({ ...metric })));
    this.samples = Object.freeze(data.samples.map((sample) => Object.freeze({
      time: sample.time,
      values: Object.freeze({ ...sample.values })
    })));
  }

  get duration(): number {
    return this.samples.at(-1)?.time ?? 0;
  }

  toJSON(): CaptureJSON {
    return {
      version: 1,
      startedAt: new Date(this.startedAt).toISOString(),
      metrics: this.metrics.map((metric) => {
        return { ...metric };
      }),
      samples: this.samples.map((sample) => {
        return {
          time: sample.time,
          values: { ...sample.values }
        };
      })
    };
  }

  toChromeTrace(
    processName = "JollyPixel"
  ): ChromeTrace {
    const traceEvents: ChromeTraceEvent[] = [
      {
        name: "process_name",
        ph: "M",
        pid: kTracePid,
        tid: kTraceTid,
        args: { name: processName }
      }
    ];
    for (const sample of this.samples) {
      const ts = Math.round(sample.time * kMicrosecondsPerMillisecond);
      for (const metric of this.metrics) {
        const value = sample.values[metric.id];
        if (value === undefined) {
          continue;
        }

        traceEvents.push({
          name: traceName(metric),
          ph: "C",
          ts,
          pid: kTracePid,
          tid: kTraceTid,
          args: { [metric.unit ?? "value"]: value }
        });
      }
    }

    return {
      traceEvents,
      displayTimeUnit: "ms"
    };
  }
}

function traceName(
  metric: CaptureMetric
): string {
  return metric.group === undefined ?
    metric.label :
    `${metric.group} / ${metric.label}`;
}
