// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  TimingEntries,
  TimingEntryType
} from "../../../src/metrics/breakdown/TimingEntries.ts";

export class FakeTimingEntries implements TimingEntries {
  readonly supported: Set<TimingEntryType>;
  readonly observers = new Map<TimingEntryType, (entries: readonly unknown[]) => void>();

  constructor(
    supported: Iterable<TimingEntryType> = ["long-animation-frame", "event", "measure"]
  ) {
    this.supported = new Set(supported);
  }

  supports(
    type: TimingEntryType
  ): boolean {
    return this.supported.has(type);
  }

  observe(
    type: TimingEntryType,
    onEntries: (entries: readonly unknown[]) => void
  ): () => void {
    this.observers.set(type, onEntries);

    return () => this.observers.delete(type);
  }

  emit(
    type: TimingEntryType,
    entries: readonly unknown[]
  ): void {
    const observer = this.observers.get(type);
    assert.ok(observer, `no ${type} observer`);
    observer(entries);
  }
}
