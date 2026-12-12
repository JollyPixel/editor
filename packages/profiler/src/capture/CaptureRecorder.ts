// Import Internal Dependencies
import {
  Capture,
  type CaptureMetric,
  type CaptureSample,
  type CaptureSpanData
} from "./Capture.ts";
import type {
  StatsFeed,
  StatsFrame,
  StatsSnapshot
} from "../metrics/StatsFeed.ts";

// CONSTANTS
const kSystemClock: CaptureClock = Object.freeze({
  now: () => performance.now(),
  epoch: () => Date.now()
});

export interface CaptureClock {
  now(): number;
  epoch(): number;
}

export interface CaptureRecorderOptions {
  /**
   * @default performance.now() and Date.now()
   */
  clock?: CaptureClock;
}

export interface CaptureStartOptions {
  /**
   * Clock time the capture counts from. `0` starts it at page load.
   * @default clock.now()
   */
  origin?: number;
}

export interface CaptureRecordOptions {
  signal?: AbortSignal;
}

export type CaptureRecordingListener = (
  recording: boolean
) => void;

export type CaptureSpanListener = (
  span: CaptureSpanData
) => void;

export class CaptureRecorder {
  readonly #stats: StatsFeed;
  readonly #clock: CaptureClock;
  readonly #listeners = new Set<CaptureRecordingListener>();
  readonly #spanListeners = new Set<CaptureSpanListener>();
  #recording: Recording | null = null;

  constructor(
    stats: StatsFeed,
    options: CaptureRecorderOptions = {}
  ) {
    this.#stats = stats;
    this.#clock = options.clock ?? kSystemClock;
  }

  get recording(): boolean {
    return this.#recording !== null;
  }

  get elapsed(): number {
    return this.#recording?.elapsed ?? 0;
  }

  get sampleCount(): number {
    return this.#recording?.sampleCount ?? 0;
  }

  start(
    options: CaptureStartOptions = {}
  ): void {
    if (this.#recording === null) {
      this.#begin(options.origin);
    }
  }

  async record(
    during: () => Promise<void>,
    options: CaptureRecordOptions = {}
  ): Promise<Capture> {
    const { signal } = options;
    signal?.throwIfAborted();
    if (this.#recording !== null) {
      throw new Error("A capture already records: stop it first.");
    }

    const recording = this.#begin();
    const aborted = Promise.withResolvers<never>();
    function abort(): void {
      aborted.reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
    try {
      await Promise.race([during(), aborted.promise]);
      if (this.#recording !== recording) {
        throw new Error("The capture was stopped before its end.");
      }

      return this.stop();
    }
    finally {
      signal?.removeEventListener("abort", abort);
      if (this.#recording === recording) {
        this.dispose();
      }
    }
  }

  subscribe(
    listener: CaptureRecordingListener
  ): () => void {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  }

  subscribeSpans(
    listener: CaptureSpanListener
  ): () => void {
    this.#spanListeners.add(listener);

    return () => this.#spanListeners.delete(listener);
  }

  whileRecording(
    acquire: () => () => void
  ): () => void {
    let release: (() => void) | null = null;
    function follow(
      recording: boolean
    ): void {
      release?.();
      release = recording ? acquire() : null;
    }
    const unsubscribe = this.subscribe(follow);
    if (this.recording) {
      follow(true);
    }

    return () => {
      unsubscribe();
      follow(false);
    };
  }

  span(
    span: CaptureSpanData
  ): void {
    if (this.#recording?.addSpan(span) !== true) {
      return;
    }

    for (const listener of this.#spanListeners) {
      listener(span);
    }
  }

  stop(): Capture {
    const capture = this.#end();
    if (capture === null) {
      throw new Error("No capture is recording");
    }

    return capture;
  }

  dispose(): void {
    this.#end();
  }

  #begin(
    origin?: number
  ): Recording {
    const recording = new Recording(this.#stats, this.#clock, origin);
    this.#recording = recording;
    this.#notify(true);

    return recording;
  }

  #end(): Capture | null {
    const recording = this.#recording;
    if (recording === null) {
      return null;
    }

    this.#recording = null;
    const capture = recording.stop();
    this.#notify(false);

    return capture;
  }

  #notify(
    recording: boolean
  ): void {
    for (const listener of this.#listeners) {
      listener(recording);
    }
  }
}

class Recording {
  readonly #stats: StatsFeed;
  readonly #clock: CaptureClock;
  readonly #origin: number;
  readonly #startedAt: number;
  readonly #metrics = new Map<string, CaptureMetric>();
  readonly #samples: CaptureSample[] = [];
  readonly #frames: StatsFrame[] = [];
  readonly #spans: CaptureSpanData[] = [];
  readonly #release: (() => void)[];
  #revision = -1;

  constructor(
    stats: StatsFeed,
    clock: CaptureClock,
    origin: number | undefined
  ) {
    const now = clock.now();
    this.#stats = stats;
    this.#clock = clock;
    this.#origin = Math.min(now, origin ?? now);
    this.#startedAt = clock.epoch() - (now - this.#origin);
    this.#release = [
      stats.subscribe((snapshot) => this.#addSample(snapshot)),
      stats.subscribeFrames((frame) => this.#addFrame(frame))
    ];
  }

  get elapsed(): number {
    return Math.max(0, this.#clock.now() - this.#origin);
  }

  get sampleCount(): number {
    return this.#samples.length;
  }

  addSpan(
    span: CaptureSpanData
  ): boolean {
    const rebased = this.#rebase(span);
    if (rebased === null) {
      return false;
    }

    this.#spans.push({ ...span, ...rebased });

    return true;
  }

  stop(): Capture {
    for (const release of this.#release) {
      release();
    }

    return new Capture({
      startedAt: this.#startedAt,
      metrics: [...this.#metrics.values()],
      samples: this.#samples,
      frames: this.#frames,
      spans: this.#spans
    });
  }

  #addFrame(
    frame: StatsFrame
  ): void {
    const rebased = this.#rebase(frame);
    if (rebased !== null) {
      this.#frames.push(rebased);
    }
  }

  #addSample(
    snapshot: StatsSnapshot
  ): void {
    if (this.#revision !== this.#stats.revision) {
      this.#revision = this.#stats.revision;
      for (const definition of this.#stats.definitions) {
        if (!this.#metrics.has(definition.id)) {
          this.#metrics.set(definition.id, definition);
        }
      }
    }

    this.#samples.push({
      time: this.elapsed,
      values: { ...snapshot }
    });
  }

  #rebase(
    interval: StatsFrame
  ): StatsFrame | null {
    const start = interval.start - this.#origin;
    if (!Number.isFinite(start) || start < 0 || !Number.isFinite(interval.duration)) {
      return null;
    }

    return {
      start,
      duration: Math.max(0, interval.duration)
    };
  }
}
