// Import Third-party Dependencies
import {
  asError,
  type TaskChain
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { Logger } from "../common/logger.ts";
import { RetryTimer } from "./RetryTimer.ts";

export interface DeferredSaveOptions {
  save: () => Promise<void>;
  /**
   * Runs the saves the timer starts. `flush()` is called from one of its tasks.
   */
  queue: TaskChain;
  /**
   * Logged when a save fails.
   */
  failure: string;
  logger: Logger;
}

export class DeferredSave {
  #save: () => Promise<void>;
  #failure: string;
  #logger: Logger;
  #timer: RetryTimer;
  #dirty = false;

  constructor(
    options: DeferredSaveOptions
  ) {
    const { queue } = options;
    this.#save = options.save;
    this.#failure = options.failure;
    this.#logger = options.logger;
    this.#timer = new RetryTimer(
      () => queue.run(() => this.flush())
    );
  }

  touch(): void {
    this.#dirty = true;
  }

  schedule(): void {
    if (this.#dirty) {
      this.#timer.schedule();
    }
  }

  async flush(): Promise<void> {
    if (!this.#dirty) {
      return;
    }

    this.#dirty = false;
    try {
      await this.#save();
      this.#timer.reset();
    }
    catch (error) {
      this.#dirty = true;
      this.#timer.schedule();
      this.#logger
        .withMetadata({
          reason: asError(error).message
        })
        .warn(this.#failure);
    }
  }

  close(): void {
    this.#timer.close();
  }
}
