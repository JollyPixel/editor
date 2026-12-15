export class MarkdownEdit {
  static between(
    before: string,
    after: string
  ): MarkdownEdit {
    const limit = Math.min(before.length, after.length);
    let start = 0;
    while (start < limit && before[start] === after[start]) {
      start++;
    }

    let beforeEnd = before.length;
    let afterEnd = after.length;
    while (
      beforeEnd > start &&
      afterEnd > start &&
      before[beforeEnd - 1] === after[afterEnd - 1]
    ) {
      beforeEnd--;
      afterEnd--;
    }

    return new MarkdownEdit(
      start,
      before.slice(start, beforeEnd),
      after.slice(start, afterEnd)
    );
  }

  readonly at: number;
  readonly deleted: string;
  readonly inserted: string;

  constructor(
    at: number,
    deleted: string,
    inserted: string
  ) {
    if (!Number.isInteger(at) || at < 0) {
      throw new RangeError(`A Markdown edit starts at a non-negative integer, got ${at}.`);
    }

    this.at = at;
    this.deleted = deleted;
    this.inserted = inserted;
  }

  get end(): number {
    return this.at + this.deleted.length;
  }

  get empty(): boolean {
    return this.deleted === "" && this.inserted === "";
  }

  shiftedBy(
    offset: number
  ): MarkdownEdit {
    return new MarkdownEdit(this.at + offset, this.deleted, this.inserted);
  }

  applyTo(
    text: string
  ): string {
    if (text.slice(this.at, this.end) !== this.deleted) {
      throw new RangeError(`The Markdown edit at ${this.at} does not match the text it replaces.`);
    }

    return text.slice(0, this.at) + this.inserted + text.slice(this.end);
  }

  mapPosition(
    position: number
  ): number {
    if (position <= this.at) {
      return position;
    }
    if (position >= this.end) {
      return position + this.inserted.length - this.deleted.length;
    }

    return this.at + this.inserted.length;
  }
}
