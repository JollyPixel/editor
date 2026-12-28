// Import Third-party Dependencies
import { TaskChain } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { StudioWindow } from "../../window/StudioWindow.ts";
import {
  PLAY_LOGS,
  PLAY_START,
  type PlayFrame,
  type PlayLogEntry,
  type PlayLogLevel,
  type PlayLogSource
} from "../../window/protocol.ts";
import {
  parseStack,
  type StackFrame
} from "./StackFrames.ts";
import type { PlayTrace } from "./PlayTrace.ts";

// CONSTANTS
const kFlushDelay = 100;
const kMaxPending = 500;

export interface PlayReport {
  readonly level: PlayLogLevel;
  readonly source: PlayLogSource;
  readonly namespace?: string;
  readonly message: string;
  /**
   * Every frame of an error is kept, only the project script frames of a call.
   */
  readonly trace: PlayTrace | null;
}

export interface FrameSources {
  resolve(
    frame: StackFrame
  ): Promise<PlayFrame>;
}

export interface PlayReporterOptions {
  studio: StudioWindow;
  sources: FrameSources;
  /**
   * @default Date.now
   */
  now?: () => number;
  /**
   * Milliseconds reports wait to be posted together.
   * @default 100
   */
  delay?: number;
}

interface PendingReport extends PlayReport {
  readonly time: number;
}

export class PlayReporter {
  #studio: StudioWindow;
  #sources: FrameSources;
  #now: () => number;
  #delay: number;
  #pending: PendingReport[] = [];
  #dropped = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #sending = new TaskChain();

  constructor(
    options: PlayReporterOptions
  ) {
    this.#studio = options.studio;
    this.#sources = options.sources;
    this.#now = options.now ?? Date.now;
    this.#delay = options.delay ?? kFlushDelay;
  }

  started(
    scene: string
  ): void {
    this.#studio.postMessage({
      type: PLAY_START,
      scene,
      time: this.#now()
    }, location.origin);
  }

  report(
    report: PlayReport
  ): void {
    if (this.#pending.length >= kMaxPending) {
      this.#dropped++;
    }
    else {
      this.#pending.push({
        ...report,
        time: this.#now()
      });
    }
    this.#timer ??= setTimeout(() => {
      this.#timer = null;
      void this.flush();
    }, this.#delay);
  }

  flush(): Promise<void> {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    const pending = this.#pending;
    const dropped = this.#dropped;
    this.#pending = [];
    this.#dropped = 0;
    if (pending.length === 0) {
      return this.#sending.settled();
    }

    return this.#sending.run(async() => {
      const entries = await Promise.all(
        pending.map((report) => this.#entry(report))
      );
      if (dropped > 0) {
        entries.push({
          level: "warn",
          source: "console",
          namespace: "",
          message: `${dropped} more messages were dropped: too many at once.`,
          time: pending[pending.length - 1].time,
          frames: []
        });
      }
      this.#studio.postMessage({
        type: PLAY_LOGS,
        entries
      }, location.origin);
    });
  }

  async #entry(
    report: PendingReport
  ): Promise<PlayLogEntry> {
    const { trace } = report;
    const frames = trace === null ?
      [] :
      await Promise.all(parseStack(trace.stack).map((frame) => this.#resolve(frame)));

    return {
      level: report.level,
      source: report.source,
      namespace: report.namespace ?? "",
      message: report.message,
      time: report.time,
      frames: trace?.origin === "call" ?
        frames.filter((frame) => frame.script !== null) :
        frames
    };
  }

  async #resolve(
    frame: StackFrame
  ): Promise<PlayFrame> {
    try {
      return await this.#sources.resolve(frame);
    }
    catch {
      return {
        call: frame.call,
        file: frame.url,
        line: frame.line,
        column: frame.column,
        script: null
      };
    }
  }
}
