// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Internal Dependencies
import { stubProperty } from "./stubProperty.ts";

export interface FakeObserver {
  readonly options: Record<string, unknown>;
  notify(...entries: unknown[]): void;
}

export function fakeObservers(
  t: TestContext,
  scope: object,
  name: "ResizeObserver" | "IntersectionObserver" | "PerformanceObserver",
  supportedEntryTypes: string[] = []
): Set<FakeObserver> {
  const active = new Set<FakeObserver>();

  class Observer {
    static readonly supportedEntryTypes = supportedEntryTypes;

    readonly #callback: (entries: unknown) => void;
    #active: FakeObserver | null = null;

    constructor(callback: (entries: unknown) => void) {
      this.#callback = callback;
    }

    observe(options: Record<string, unknown>): void {
      this.#active = {
        options,
        notify: (...entries) => this.#callback(
          name === "PerformanceObserver" ? { getEntries: () => entries } : entries
        )
      };
      active.add(this.#active);
    }

    disconnect(): void {
      if (this.#active !== null) {
        active.delete(this.#active);
      }
    }
  }
  stubProperty(t, scope, name, Observer);

  return active;
}
