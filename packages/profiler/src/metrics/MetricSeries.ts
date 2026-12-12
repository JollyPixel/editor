// Import Internal Dependencies
import type {
  MetricAggregation,
  MetricDefinition
} from "./MetricDefinition.ts";

export class MetricSeries {
  readonly definition: MetricDefinition;
  readonly #history: number[];
  #historyCount = 0;
  #historyIndex = 0;
  #current = 0;
  #count = 0;
  #sum = 0;
  #max = -Infinity;
  #last = 0;

  constructor(
    definition: MetricDefinition,
    historySize: number
  ) {
    this.definition = definition;
    this.#history = Array.from({ length: historySize }, () => 0);
  }

  get current(): number {
    return this.#current;
  }

  add(
    value: number
  ): void {
    this.#count++;
    this.#sum += value;
    this.#max = Math.max(this.#max, value);
    this.#last = value;
  }

  flush(): void {
    const sample = this.definition.sample?.();
    if (sample !== undefined && Number.isFinite(sample)) {
      this.add(sample);
    }
    if (this.#count === 0) {
      return;
    }

    this.#current = this.#reduce(this.definition.aggregate ?? "last");
    this.#count = 0;
    this.#sum = 0;
    this.#max = -Infinity;

    this.#history[this.#historyIndex] = this.#current;
    this.#historyIndex = (this.#historyIndex + 1) % this.#history.length;
    this.#historyCount = Math.min(this.#history.length, this.#historyCount + 1);
  }

  history(): number[] {
    if (this.#historyCount < this.#history.length) {
      return this.#history.slice(0, this.#historyCount);
    }

    return [
      ...this.#history.slice(this.#historyIndex),
      ...this.#history.slice(0, this.#historyIndex)
    ];
  }

  #reduce(
    mode: MetricAggregation
  ): number {
    switch (mode) {
      case "average":
        return this.#sum / this.#count;
      case "max":
        return this.#max;
      default:
        return this.#last;
    }
  }
}
