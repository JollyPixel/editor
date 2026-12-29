// CONSTANTS
const kFirstDelayMs = 1_000;
const kMaxDelayMs = 60_000;

export class RetryTimer {
  #retry: () => Promise<void>;
  #delay = kFirstDelayMs;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #closed = false;

  constructor(
    retry: () => Promise<void>
  ) {
    this.#retry = retry;
  }

  schedule(): void {
    if (this.#closed || this.#timer !== null) {
      return;
    }

    this.#timer = setTimeout(() => {
      this.#timer = null;
      void this.#retry();
    }, this.#delay);
    this.#timer.unref?.();
    this.#delay = Math.min(this.#delay * 2, kMaxDelayMs);
  }

  reset(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#delay = kFirstDelayMs;
  }

  close(): void {
    this.#closed = true;
    this.reset();
  }
}
