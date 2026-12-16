// CONSTANTS
const kLevels = [80, 90, 100, 115, 130, 150, 175];

export class TextZoom {
  static readonly DEFAULT = new TextZoom(100);

  static parse(
    text: string | null
  ): TextZoom {
    const percent = Number(text);

    return kLevels.includes(percent) ? new TextZoom(percent) : TextZoom.DEFAULT;
  }

  readonly percent: number;

  private constructor(
    percent: number
  ) {
    this.percent = percent;
  }

  get larger(): TextZoom | null {
    return this.#stepped(1);
  }

  get smaller(): TextZoom | null {
    return this.#stepped(-1);
  }

  toString(): string {
    return String(this.percent);
  }

  #stepped(
    step: number
  ): TextZoom | null {
    const percent = kLevels[kLevels.indexOf(this.percent) + step];

    return percent === undefined ? null : new TextZoom(percent);
  }
}
