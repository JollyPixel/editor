// Import Third-party Dependencies
import type { Replica } from "@platformatic/sqlite-js-stream";

// CONSTANTS
export const COMPACTED_LEVEL = 1;
const kIntervalMs = 5 * 60_000;
const kSnapshotIntervalMs = 24 * 60 * 60_000;
const kNothingToCompact = new Set<unknown>([
  "ERR_NO_COMPACTION",
  "ERR_COMPACTION_TOO_EARLY"
]);

export class ReplicaMaintenance {
  #replica: Replica;
  #onError: (error: unknown) => void;
  #due = Date.now() + kIntervalMs;
  #isNeeded = true;
  #isFailing = false;

  constructor(
    replica: Replica,
    onError: (error: unknown) => void
  ) {
    this.#replica = replica;
    this.#onError = onError;
  }

  request(): void {
    this.#isNeeded = true;
  }

  async run(): Promise<void> {
    const now = Date.now();
    if (!this.#isNeeded || now < this.#due) {
      return;
    }

    this.#due = now + kIntervalMs;
    try {
      await this.#compact(now);
      this.#isNeeded = false;
      this.#isFailing = false;
    }
    catch (error) {
      if (!this.#isFailing) {
        this.#onError(new Error(
          `The older files of the replica of "${this.#replica.path}" were not compacted`,
          { cause: error }
        ));
      }
      this.#isFailing = true;
    }
  }

  async #compact(
    now: number
  ): Promise<void> {
    await this.#replica.compact({ dstLevel: COMPACTED_LEVEL });
    try {
      await this.#replica.compactSnapshot(now, kSnapshotIntervalMs);
    }
    catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        !kNothingToCompact.has(error.code)
      ) {
        throw error;
      }
    }
    await this.#replica.enforceRetention({
      snapshotRetentionMs: kSnapshotIntervalMs,
      l0RetentionMs: kIntervalMs
    });
  }
}
