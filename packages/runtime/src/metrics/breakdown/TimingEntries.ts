// CONSTANTS
const kEventDurationThreshold = 16;

export type TimingEntryType =
  | "long-animation-frame"
  | "event"
  | "measure";

export interface TimingEntries {
  supports(type: TimingEntryType): boolean;
  observe(
    type: TimingEntryType,
    onEntries: (entries: readonly unknown[]) => void
  ): () => void;
}

export interface LongFrameScript {
  readonly name: string;
  readonly invokerType: string;
  readonly source: string;
  readonly start: number;
  readonly duration: number;
}

export interface LongFrame {
  readonly start: number;
  readonly duration: number;
  readonly blockingDuration: number;
  readonly scripts: readonly LongFrameScript[];
}

export interface TimedEvent {
  readonly name: string;
  readonly start: number;
  readonly processingStart: number;
}

export interface Measure {
  readonly name: string;
  readonly start: number;
  readonly duration: number;
}

export const BROWSER_TIMING_ENTRIES: TimingEntries = Object.freeze({
  supports: (type: TimingEntryType) => typeof PerformanceObserver === "function" &&
    PerformanceObserver.supportedEntryTypes.includes(type),
  observe: (
    type: TimingEntryType,
    onEntries: (entries: readonly unknown[]) => void
  ) => {
    const observer = new PerformanceObserver((list) => {
      onEntries(list.getEntries());
    });
    observer.observe({
      type,
      buffered: type === "measure",
      ...(type === "event" ? { durationThreshold: kEventDurationThreshold } : {})
    });

    return () => observer.disconnect();
  }
});

export function parseLongFrame(
  value: unknown
): LongFrame | null {
  const start = number(field(value, "startTime"));
  const duration = number(field(value, "duration"));
  if (start === null || duration === null) {
    return null;
  }

  const entryScripts = field(value, "scripts");
  const scripts: LongFrameScript[] = [];
  for (const script of Array.isArray(entryScripts) ? entryScripts : []) {
    const scriptStart = number(field(script, "startTime"));
    const scriptDuration = number(field(script, "duration"));
    if (scriptStart !== null && scriptDuration !== null) {
      scripts.push({
        name: text(field(script, "invoker")) || "script",
        invokerType: text(field(script, "invokerType")),
        source: text(field(script, "sourceURL")),
        start: scriptStart,
        duration: scriptDuration
      });
    }
  }

  return {
    start,
    duration,
    blockingDuration: number(field(value, "blockingDuration")) ?? 0,
    scripts
  };
}

export function parseTimedEvent(
  value: unknown
): TimedEvent | null {
  const start = number(field(value, "startTime"));
  const processingStart = number(field(value, "processingStart"));

  return start === null || processingStart === null ?
    null :
    { name: text(field(value, "name")), start, processingStart };
}

export function parseMeasure(
  value: unknown
): Measure | null {
  const start = number(field(value, "startTime"));
  const duration = number(field(value, "duration"));

  return start === null || duration === null ?
    null :
    { name: text(field(value, "name")), start, duration };
}

function field(
  value: unknown,
  key: string
): unknown {
  return typeof value === "object" && value !== null ?
    Reflect.get(value, key) :
    undefined;
}

function number(
  value: unknown
): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(
  value: unknown
): string {
  return typeof value === "string" ? value : "";
}
