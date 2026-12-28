// Import Third-party Dependencies
import {
  describeMetric,
  type CaptureRecorder,
  type StatsFeed
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { StudioWindow } from "../../window/StudioWindow.ts";
import {
  PLAY_STATS,
  parsePlayControl,
  type PlayStatsFrame,
  type PlayStatsSpan
} from "../../window/protocol.ts";

export interface PlayStatsStreamOptions {
  stats: StatsFeed;
  captures: CaptureRecorder;
  studio: StudioWindow;
  /**
   * @default performance.timeOrigin
   */
  timeOrigin?: number;
}

export class PlayStatsStream {
  #stats: StatsFeed;
  #captures: CaptureRecorder;
  #studio: StudioWindow;
  #timeOrigin: number;
  #revision = -1;
  #frames: PlayStatsFrame[] = [];
  #spans: PlayStatsSpan[] = [];
  #release: (() => void)[];
  #listening = new AbortController();

  constructor(
    options: PlayStatsStreamOptions
  ) {
    this.#stats = options.stats;
    this.#captures = options.captures;
    this.#studio = options.studio;
    this.#timeOrigin = options.timeOrigin ?? performance.timeOrigin;
    this.#release = [
      options.stats.subscribeFrames((frame) => {
        this.#frames.push({ start: frame.start, duration: frame.duration });
      }),
      options.captures.subscribeSpans((span) => {
        this.#spans.push({ ...span });
      }),
      options.stats.subscribe((snapshot) => this.#flush(snapshot))
    ];
    window.addEventListener("message", (event) => {
      if (event.source === options.studio && event.origin === location.origin) {
        this.#control(event.data);
      }
    }, { signal: this.#listening.signal });
  }

  dispose(): void {
    for (const release of this.#release) {
      release();
    }
    this.#release = [];
    this.#listening.abort();
    this.#captures.dispose();
  }

  #control(
    data: unknown
  ): void {
    const control = parsePlayControl(data);
    if (control === undefined) {
      return;
    }

    if (control.recording) {
      this.#captures.start();
    }
    else {
      this.#captures.dispose();
    }
  }

  #flush(
    snapshot: Readonly<Record<string, number>>
  ): void {
    const changed = this.#revision !== this.#stats.revision;
    this.#revision = this.#stats.revision;
    const frames = this.#frames;
    const spans = this.#spans;
    this.#frames = [];
    this.#spans = [];
    this.#studio.postMessage({
      type: PLAY_STATS,
      timeOrigin: this.#timeOrigin,
      metrics: changed ? this.#stats.definitions.map(describeMetric) : null,
      snapshot: { ...snapshot },
      frames,
      spans
    }, location.origin);
  }
}
