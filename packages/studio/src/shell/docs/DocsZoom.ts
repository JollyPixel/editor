// CONSTANTS
const kLevels = [80, 90, 100, 115, 130, 150, 175];

export class DocsZoom {
  static readonly DEFAULT = new DocsZoom(100);

  static parse(
    text: string | null
  ): DocsZoom {
    const percent = Number(text);

    return kLevels.includes(percent) ? new DocsZoom(percent) : DocsZoom.DEFAULT;
  }

  readonly percent: number;

  private constructor(
    percent: number
  ) {
    this.percent = percent;
  }

  get larger(): DocsZoom | null {
    return this.#stepped(1);
  }

  get smaller(): DocsZoom | null {
    return this.#stepped(-1);
  }

  toString(): string {
    return String(this.percent);
  }

  #stepped(
    step: number
  ): DocsZoom | null {
    const percent = kLevels[kLevels.indexOf(this.percent) + step];

    return percent === undefined ? null : new DocsZoom(percent);
  }
}
