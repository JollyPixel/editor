// Import Third-party Dependencies
import type {
  CaptureSpanData,
  CaptureSpanListener,
  MetricDefinition,
  StatsFeed,
  StatsFrameListener,
  StatsListener,
  StatsSnapshot
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { PlayStatsMessage } from "./protocol.ts";

// CONSTANTS
const kHistorySize = 60;

export interface PlayStatsOptions {
  /**
   * @default performance.timeOrigin
   */
  timeOrigin?: number;
}

export type PlayStatsActiveListener = (
  active: boolean
) => void;

export class PlayStats implements StatsFeed {
  readonly #timeOrigin: number;
  readonly #listeners = new Set<StatsListener>();
  readonly #frameListeners = new Set<StatsFrameListener>();
  readonly #spanListeners = new Set<CaptureSpanListener>();
  readonly #activeListeners = new Set<PlayStatsActiveListener>();
  #definitions: readonly MetricDefinition[] = [];
  #histories = new Map<string, number[]>();
  #snapshot: StatsSnapshot = {};
  #revision = 0;
  #active = false;

  constructor(
    options: PlayStatsOptions = {}
  ) {
    this.#timeOrigin = options.timeOrigin ?? performance.timeOrigin;
  }

  get active(): boolean {
    return this.#active;
  }

  get revision(): number {
    return this.#revision;
  }

  get definitions(): readonly MetricDefinition[] {
    return this.#definitions;
  }

  snapshot(): StatsSnapshot {
    return { ...this.#snapshot };
  }

  history(
    id: string
  ): number[] {
    return [...this.#histories.get(id) ?? []];
  }

  subscribe(
    listener: StatsListener
  ): () => void {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  }

  subscribeFrames(
    listener: StatsFrameListener
  ): () => void {
    this.#frameListeners.add(listener);

    return () => this.#frameListeners.delete(listener);
  }

  subscribeSpans(
    listener: CaptureSpanListener
  ): () => void {
    this.#spanListeners.add(listener);

    return () => this.#spanListeners.delete(listener);
  }

  subscribeActive(
    listener: PlayStatsActiveListener
  ): () => void {
    this.#activeListeners.add(listener);

    return () => this.#activeListeners.delete(listener);
  }

  frames(
    count: number
  ): Promise<void> {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    let seen = 0;
    const stopFrames = this.subscribeFrames(() => {
      if (++seen >= count) {
        stop();
        resolve();
      }
    });
    const stopActive = this.subscribeActive((active) => {
      if (!active) {
        stop();
        reject(new Error("The game stopped before its frames arrived."));
      }
    });
    function stop(): void {
      stopFrames();
      stopActive();
    }

    return promise;
  }

  reset(): void {
    this.#definitions = [];
    this.#histories.clear();
    this.#snapshot = {};
    this.#revision++;
    this.#setActive(false);
  }

  apply(
    message: PlayStatsMessage
  ): void {
    if (message.metrics !== null) {
      this.#definitions = Object.freeze(message.metrics.map(
        (metric) => Object.freeze({ ...metric })
      ));
      const ids = new Set(this.#definitions.map((definition) => definition.id));
      for (const id of this.#histories.keys()) {
        if (!ids.has(id)) {
          this.#histories.delete(id);
        }
      }
      this.#revision++;
    }

    const shift = message.timeOrigin - this.#timeOrigin;
    for (const frame of message.frames) {
      const mirrored = { start: frame.start + shift, duration: frame.duration };
      for (const listener of this.#frameListeners) {
        listener(mirrored);
      }
    }
    for (const span of message.spans) {
      const mirrored: CaptureSpanData = { ...span, start: span.start + shift };
      for (const listener of this.#spanListeners) {
        listener(mirrored);
      }
    }

    this.#snapshot = { ...message.snapshot };
    for (const [id, value] of Object.entries(message.snapshot)) {
      const history = this.#histories.get(id) ?? [];
      history.push(value);
      if (history.length > kHistorySize) {
        history.shift();
      }
      this.#histories.set(id, history);
    }
    for (const listener of this.#listeners) {
      listener(this.snapshot());
    }
    this.#setActive(true);
  }

  #setActive(
    active: boolean
  ): void {
    if (this.#active !== active) {
      this.#active = active;
      for (const listener of this.#activeListeners) {
        listener(active);
      }
    }
  }
}
