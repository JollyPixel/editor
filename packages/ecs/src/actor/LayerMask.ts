export class LayerMask {
  static readonly COUNT = 32;
  static readonly NONE = new LayerMask(0);
  static readonly DEFAULT = new LayerMask(1);
  static readonly ALL = new LayerMask(0xFFFFFFFF);

  static from(
    layers: Iterable<number>
  ): LayerMask {
    let bits = 0;
    for (const layer of layers) {
      bits |= LayerMask.#bit(layer);
    }

    return new LayerMask(bits >>> 0);
  }

  static parse(
    value: unknown
  ): LayerMask | undefined {
    return typeof value === "number" && LayerMask.#fits(value) ?
      new LayerMask(value) :
      undefined;
  }

  static #fits(
    bits: number
  ): boolean {
    return Number.isInteger(bits) && bits >= 0 && bits <= 0xFFFFFFFF;
  }

  static #bit(
    layer: number
  ): number {
    if (!Number.isInteger(layer) || layer < 0 || layer >= LayerMask.COUNT) {
      throw new RangeError(`A layer is an integer from 0 to ${LayerMask.COUNT - 1}, got ${layer}.`);
    }

    return 1 << layer;
  }

  readonly bits: number;

  constructor(
    bits: number
  ) {
    if (!LayerMask.#fits(bits)) {
      throw new RangeError(`A layer mask is an integer from 0 to ${0xFFFFFFFF}, got ${bits}.`);
    }

    this.bits = bits >>> 0;
  }

  get isDefault(): boolean {
    return this.bits === LayerMask.DEFAULT.bits;
  }

  has(
    layer: number
  ): boolean {
    return (this.bits & LayerMask.#bit(layer)) !== 0;
  }

  overlaps(
    other: LayerMask
  ): boolean {
    return (this.bits & other.bits) !== 0;
  }

  with(
    layer: number
  ): LayerMask {
    return new LayerMask((this.bits | LayerMask.#bit(layer)) >>> 0);
  }

  without(
    layer: number
  ): LayerMask {
    return new LayerMask((this.bits & ~LayerMask.#bit(layer)) >>> 0);
  }

  equals(
    other: LayerMask
  ): boolean {
    return this.bits === other.bits;
  }

  * layers(): IterableIterator<number> {
    for (let layer = 0; layer < LayerMask.COUNT; layer++) {
      if ((this.bits & (1 << layer)) !== 0) {
        yield layer;
      }
    }
  }

  toJSON(): number {
    return this.bits;
  }
}
