// CONSTANTS
const kUnmeasured = 0;

export type ScreenElement = Pick<Element, "clientHeight">;

export class ScreenSize {
  fraction: number;
  pixels: number | null = null;

  #element: () => ScreenElement | null;

  constructor(
    fraction: number,
    element: () => ScreenElement | null
  ) {
    this.fraction = fraction;
    this.#element = element;
  }

  toFraction(): number {
    if (this.pixels === null) {
      return this.fraction;
    }
    const height = this.#element()?.clientHeight ?? kUnmeasured;

    return height > 0 ? this.pixels / height : this.fraction;
  }
}
