// Import Internal Dependencies
import type {
  PlayLogEntry,
  PlayLogLevel
} from "./protocol.ts";

// CONSTANTS
export const PLAY_LOG_CHANGE = "play-log-change";
export const PLAY_LOG_CAPACITY = 1000;

export interface PlayRunRow {
  readonly kind: "run";
  readonly id: number;
  readonly scene: string;
  readonly time: number;
}

export interface PlayEntryRow {
  readonly kind: "entry";
  readonly id: number;
  readonly entry: PlayLogEntry;
  /**
   * How many identical entries in a row this one stands for.
   */
  readonly count: number;
}

export type PlayLogRow = PlayRunRow | PlayEntryRow;

export type PlayLogCounts = Readonly<Record<PlayLogLevel, number>>;

export interface PlayLogOptions {
  /**
   * @default PLAY_LOG_CAPACITY
   */
  capacity?: number;
  /**
   * Asked when a run starts: true empties the log of the runs before it.
   * @default () => false
   */
  clearsOnStart?: () => boolean;
}

export class PlayLog extends EventTarget {
  #rows: PlayLogRow[] = [];
  #nextId = 0;
  #capacity: number;
  #clearsOnStart: () => boolean;

  constructor(
    options: PlayLogOptions = {}
  ) {
    super();
    this.#capacity = options.capacity ?? PLAY_LOG_CAPACITY;
    this.#clearsOnStart = options.clearsOnStart ?? (() => false);
  }

  get rows(): readonly PlayLogRow[] {
    return [...this.#rows];
  }

  get failed(): boolean {
    return this.#rows.some(
      (row) => row.kind === "entry" && row.entry.level === "error"
    );
  }

  counts(): PlayLogCounts {
    const counts: Record<PlayLogLevel, number> = {
      debug: 0,
      log: 0,
      info: 0,
      warn: 0,
      error: 0
    };
    for (const row of this.#rows) {
      if (row.kind === "entry") {
        counts[row.entry.level] += row.count;
      }
    }

    return counts;
  }

  start(
    scene: string,
    time: number
  ): void {
    if (this.#clearsOnStart()) {
      this.#rows = [];
    }
    this.#push({
      kind: "run",
      id: this.#nextId++,
      scene,
      time
    });
    this.#changed();
  }

  append(
    entries: Iterable<PlayLogEntry>
  ): void {
    for (const entry of entries) {
      const last = this.#rows.at(-1);
      if (last?.kind === "entry" && sameEntry(last.entry, entry)) {
        this.#rows[this.#rows.length - 1] = {
          ...last,
          entry,
          count: last.count + 1
        };
      }
      else {
        this.#push({
          kind: "entry",
          id: this.#nextId++,
          entry,
          count: 1
        });
      }
    }
    this.#changed();
  }

  clear(): void {
    this.#rows = [];
    this.#changed();
  }

  #push(
    row: PlayLogRow
  ): void {
    this.#rows.push(row);
    if (this.#rows.length > this.#capacity) {
      this.#rows.splice(0, this.#rows.length - this.#capacity);
    }
  }

  #changed(): void {
    this.dispatchEvent(new Event(PLAY_LOG_CHANGE));
  }
}

function sameEntry(
  left: PlayLogEntry,
  right: PlayLogEntry
): boolean {
  return left.level === right.level &&
    left.source === right.source &&
    left.namespace === right.namespace &&
    left.message === right.message &&
    JSON.stringify(left.frames) === JSON.stringify(right.frames);
}
