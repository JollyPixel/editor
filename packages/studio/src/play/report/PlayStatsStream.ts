// Import Third-party Dependencies
import {
  describeMetric,
  type StatsFeed
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  PLAY_STATS,
  type PlayStatsFrame,
  type PlayStatsMessage
} from "../protocol.ts";

export interface PlayStatsStreamOptions {
  stats: StatsFeed;
  post: (message: PlayStatsMessage) => void;
  /**
   * @default performance.timeOrigin
   */
  timeOrigin?: number;
}

export class PlayStatsStream {
  #stats: StatsFeed;
  #post: (message: PlayStatsMessage) => void;
  #timeOrigin: number;
  #revision = -1;
  #frames: PlayStatsFrame[] = [];
  #release: (() => void)[];

  constructor(
    options: PlayStatsStreamOptions
  ) {
    this.#stats = options.stats;
    this.#post = options.post;
    this.#timeOrigin = options.timeOrigin ?? performance.timeOrigin;
    this.#release = [
      options.stats.subscribeFrames((frame) => {
        this.#frames.push({ start: frame.start, duration: frame.duration });
      }),
      options.stats.subscribe((snapshot) => this.#flush(snapshot))
    ];
  }

  dispose(): void {
    for (const release of this.#release) {
      release();
    }
    this.#release = [];
  }

  #flush(
    snapshot: Readonly<Record<string, number>>
  ): void {
    const changed = this.#revision !== this.#stats.revision;
    this.#revision = this.#stats.revision;
    const frames = this.#frames;
    this.#frames = [];
    this.#post({
      type: PLAY_STATS,
      timeOrigin: this.#timeOrigin,
      metrics: changed ? this.#stats.definitions.map(describeMetric) : null,
      snapshot: { ...snapshot },
      frames
    });
  }
}
