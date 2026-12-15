// Import Internal Dependencies
import type { MarkdownEdit } from "./MarkdownEdit.ts";

export class MarkdownSpan {
  readonly start: number;
  readonly end: number;

  constructor(
    start: number,
    end = start
  ) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) {
      throw new RangeError(`A Markdown span runs forward from a non-negative offset, got ${start}..${end}.`);
    }

    this.start = start;
    this.end = end;
  }

  get empty(): boolean {
    return this.start === this.end;
  }

  textIn(
    markdown: string
  ): string {
    return markdown.slice(this.start, this.end);
  }

  intersects(
    start: number,
    end: number
  ): boolean {
    return this.empty ?
      start < this.start && this.start < end :
      start < this.end && this.start < end;
  }

  resized(
    length: number
  ): MarkdownSpan {
    return new MarkdownSpan(this.start, this.start + length);
  }

  extendedTo(
    start: number
  ): MarkdownSpan {
    return new MarkdownSpan(Math.min(start, this.start), this.end);
  }

  across(
    edit: MarkdownEdit
  ): MarkdownSpan | null {
    if (edit.empty) {
      return this;
    }
    if (edit.end < this.start || (edit.end === this.start && (edit.deleted === "" || edit.at < this.start))) {
      const shift = edit.inserted.length - edit.deleted.length;

      return new MarkdownSpan(this.start + shift, this.end + shift);
    }
    if (edit.at > this.end || (edit.at === this.end && (!this.empty || edit.deleted !== ""))) {
      return this;
    }

    return null;
  }

  foundIn(
    before: string,
    after: string,
    near: number
  ): MarkdownSpan | null {
    const text = this.textIn(before);
    if (text === "") {
      return null;
    }

    let found = -1;
    for (let at = after.indexOf(text); at !== -1; at = after.indexOf(text, at + 1)) {
      if (found === -1 || Math.abs(at - near) < Math.abs(found - near)) {
        found = at;
      }
    }

    return found === -1 ? null : new MarkdownSpan(found, found + text.length);
  }
}
