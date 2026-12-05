// Import Internal Dependencies
import { randomToken } from "../providers/OAuthProvider.ts";

// CONSTANTS
const kDefaultCapacity = 10_000;

interface Entry<TValue> {
  value: TValue;
  expiresAt: number;
}

export interface SignInFlowsOptions {
  /**
   * How long a flow stays usable, in milliseconds.
   */
  timeout: number;
  /**
   * Flows kept at once; opening one more drops the oldest.
   * @default 10_000
   */
  capacity?: number;
}

export class SignInFlows<TValue> {
  #entries = new Map<string, Entry<TValue>>();
  #timeout: number;
  #capacity: number;

  constructor(
    options: SignInFlowsOptions
  ) {
    this.#timeout = options.timeout;
    this.#capacity = options.capacity ?? kDefaultCapacity;
  }

  open(
    value: TValue
  ): string {
    this.#prune();
    const id = randomToken();
    this.#entries.set(id, {
      value,
      expiresAt: Date.now() + this.#timeout
    });

    return id;
  }

  peek(
    id: string | undefined
  ): TValue | null {
    if (id === undefined) {
      return null;
    }
    const entry = this.#entries.get(id);
    if (entry === undefined) {
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      this.#entries.delete(id);

      return null;
    }

    return entry.value;
  }

  take(
    id: string | undefined
  ): TValue | null {
    const value = this.peek(id);
    if (id !== undefined) {
      this.#entries.delete(id);
    }

    return value;
  }

  #prune(): void {
    const now = Date.now();
    for (const [id, entry] of this.#entries) {
      if (entry.expiresAt <= now) {
        this.#entries.delete(id);
      }
    }
    for (const id of this.#entries.keys()) {
      if (this.#entries.size < this.#capacity) {
        break;
      }
      this.#entries.delete(id);
    }
  }
}
