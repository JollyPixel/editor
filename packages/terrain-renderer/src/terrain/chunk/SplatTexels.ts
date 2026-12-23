// CONSTANTS
export const SPLAT_CHANNELS = 4;
export const SPLAT_WEIGHT_TOTAL = 255;

export class SplatTexels {
  readonly indices: Uint8Array;
  readonly weights: Uint8Array;

  static uniform(
    count: number,
    slot = 0
  ): SplatTexels {
    const indices = new Uint8Array(count * SPLAT_CHANNELS);
    const weights = new Uint8Array(count * SPLAT_CHANNELS);
    for (let offset = 0; offset < indices.length; offset += SPLAT_CHANNELS) {
      indices[offset] = slot;
      weights[offset] = SPLAT_WEIGHT_TOTAL;
    }

    return SplatTexels.#trusted(indices, weights);
  }

  static decode(
    bytes: Uint8Array,
    count: number
  ): SplatTexels | null {
    const half = count * SPLAT_CHANNELS;
    if (bytes.byteLength !== half * 2) {
      return null;
    }

    const weights = bytes.slice(half);

    return SplatTexels.#balanced(weights) ?
      SplatTexels.#trusted(bytes.slice(0, half), weights) :
      null;
  }

  static #skipCheck = false;

  static #trusted(
    indices: Uint8Array,
    weights: Uint8Array
  ): SplatTexels {
    SplatTexels.#skipCheck = true;
    try {
      return new SplatTexels(indices, weights);
    }
    finally {
      SplatTexels.#skipCheck = false;
    }
  }

  static #balanced(
    weights: Uint8Array
  ): boolean {
    for (let offset = 0; offset < weights.length; offset += SPLAT_CHANNELS) {
      let total = 0;
      for (let channel = 0; channel < SPLAT_CHANNELS; channel++) {
        total += weights[offset + channel];
      }
      if (total !== SPLAT_WEIGHT_TOTAL) {
        return false;
      }
    }

    return true;
  }

  constructor(
    indices: Uint8Array,
    weights: Uint8Array
  ) {
    const balanced = SplatTexels.#skipCheck || SplatTexels.#balanced(weights);
    if (indices.length !== weights.length || !balanced) {
      throw new RangeError(
        `Splat texels need ${SPLAT_CHANNELS} slots each, whose weights sum to ${SPLAT_WEIGHT_TOTAL}.`
      );
    }

    this.indices = indices;
    this.weights = weights;
  }

  get count(): number {
    return this.indices.length / SPLAT_CHANNELS;
  }

  copy(): SplatTexels {
    return SplatTexels.#trusted(this.indices.slice(), this.weights.slice());
  }

  encode(): Uint8Array {
    const bytes = new Uint8Array(this.indices.length * 2);
    bytes.set(this.indices, 0);
    bytes.set(this.weights, this.indices.length);

    return bytes;
  }

  dominantSlot(
    texel: number
  ): number {
    const offset = texel * SPLAT_CHANNELS;
    let best = offset;
    for (let index = offset + 1; index < offset + SPLAT_CHANNELS; index++) {
      if (this.weights[index] > this.weights[best]) {
        best = index;
      }
    }

    return this.indices[best];
  }

  blend(
    texel: number,
    slot: number,
    amount: number
  ): void {
    const offset = texel * SPLAT_CHANNELS;
    const shares = Array.from(
      this.weights.subarray(offset, offset + SPLAT_CHANNELS),
      (weight) => weight / SPLAT_WEIGHT_TOTAL
    );
    let target = shares.findIndex((share, channel) => share > 0 && this.indices[offset + channel] === slot);
    if (target === -1) {
      target = shares.indexOf(Math.min(...shares));
      const rest = 1 - shares[target];
      shares[target] = 0;
      for (let channel = 0; channel < SPLAT_CHANNELS; channel++) {
        shares[channel] = rest > 0 ? shares[channel] / rest : 0;
      }
      this.indices[offset + target] = slot;
    }
    for (let channel = 0; channel < SPLAT_CHANNELS; channel++) {
      shares[channel] *= 1 - amount;
    }
    shares[target] += amount;

    const quantised = shares.map((share) => Math.round(share * SPLAT_WEIGHT_TOTAL));
    const total = quantised.reduce((sum, weight) => sum + weight, 0);
    const largest = quantised.indexOf(Math.max(...quantised));
    quantised[largest] += SPLAT_WEIGHT_TOTAL - total;
    this.weights.set(quantised, offset);
  }
}
