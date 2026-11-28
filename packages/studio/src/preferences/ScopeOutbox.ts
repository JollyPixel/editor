// Import Third-party Dependencies
import type { PreferenceOverrides } from "@jolly-pixel/preferences";

export type ScopeDelivery = (
  scope: string,
  overrides: PreferenceOverrides
) => Promise<void>;

export class ScopeOutbox {
  #deliver: ScopeDelivery;
  #pending = new Map<string, PreferenceOverrides>();
  #delivering = new Set<string>();

  constructor(
    deliver: ScopeDelivery
  ) {
    this.#deliver = deliver;
  }

  post(
    scope: string,
    overrides: PreferenceOverrides
  ): void {
    this.#pending.set(scope, overrides);
    void this.#flush(scope);
  }

  async #flush(
    scope: string
  ): Promise<void> {
    if (this.#delivering.has(scope)) {
      return;
    }

    this.#delivering.add(scope);
    try {
      let overrides = this.#pending.get(scope);
      while (overrides !== undefined) {
        this.#pending.delete(scope);
        await this.#deliver(scope, overrides);
        overrides = this.#pending.get(scope);
      }
    }
    finally {
      this.#delivering.delete(scope);
    }
  }
}
