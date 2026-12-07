export class LiveSection<TValue> {
  #target: EventTarget;
  #event: string;
  #value: TValue;

  constructor(
    target: EventTarget,
    event: string,
    value: TValue
  ) {
    this.#target = target;
    this.#event = event;
    this.#value = value;
  }

  get value(): TValue {
    return this.#value;
  }

  replace(
    value: TValue
  ): void {
    if (JSON.stringify(value) === JSON.stringify(this.#value)) {
      return;
    }

    this.#value = value;
    this.#target.dispatchEvent(new Event(this.#event));
  }
}
