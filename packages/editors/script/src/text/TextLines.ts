// Import Third-party Dependencies
import { TextFormat } from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import { LineRange } from "./LineRange.ts";
import type { ScriptCaret } from "./ScriptCaret.ts";

export interface LinePosition {
  readonly line: number;
  readonly column: number;
}

// CONSTANTS
const kWhitespaceMarks = new Map([
  [" ", "·"],
  ["\t", "→"]
]);

export class TextLines {
  readonly text: string;
  readonly lines: readonly string[];
  readonly format: TextFormat;

  #starts: number[];
  #widest: number | undefined;

  constructor(
    text: string,
    format = TextFormat.DEFAULT
  ) {
    this.text = text;
    this.format = format;
    this.lines = text.split("\n");
    this.#starts = [];
    let start = 0;
    for (const line of this.lines) {
      this.#starts.push(start);
      start += line.length + 1;
    }
  }

  get count(): number {
    return this.lines.length;
  }

  get range(): LineRange {
    return new LineRange(0, this.lines.length - 1);
  }

  get widest(): number {
    if (this.#widest === undefined) {
      this.#widest = 0;
      for (let line = 0; line < this.lines.length; line++) {
        this.#widest = Math.max(this.#widest, this.visualWidth(line));
      }
    }

    return this.#widest;
  }

  line(
    line: number
  ): string {
    return this.lines[line] ?? "";
  }

  position(
    offset: number
  ): LinePosition {
    let low = 0;
    let high = this.#starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (this.#starts[middle] <= offset) {
        low = middle;
      }
      else {
        high = middle - 1;
      }
    }

    return {
      line: low,
      column: Math.min(offset - this.#starts[low], this.lines[low].length)
    };
  }

  clampedOffset(
    position: LinePosition
  ): number {
    const line = Math.min(Math.max(position.line, 0), this.lines.length - 1);
    const column = Math.min(Math.max(position.column, 0), this.lines[line].length);

    return this.#starts[line] + column;
  }

  lineStart(
    line: number
  ): number {
    return this.#starts[line];
  }

  lineEnd(
    line: number
  ): number {
    return this.#starts[line] + this.lines[line].length;
  }

  selectedBy(
    caret: ScriptCaret
  ): LineRange {
    return new LineRange(
      this.position(caret.start).line,
      this.position(Math.max(caret.start, caret.end - 1)).line
    );
  }

  guideWidth(
    line: number
  ): number {
    let above = line;
    while (above > 0 && this.#blank(above)) {
      above--;
    }
    let below = line;
    while (below < this.lines.length - 1 && this.#blank(below)) {
      below++;
    }

    return Math.min(this.#indentWidth(above), this.#indentWidth(below));
  }

  whitespaceMarks(
    line: number
  ): string {
    let marks = "";
    for (const character of this.line(line).split("")) {
      const mark = kWhitespaceMarks.get(character) ?? " ";
      marks += mark.padEnd(this.#advance(marks.length, character) - marks.length);
    }

    return marks;
  }

  lineBefore(
    offset: number
  ): string {
    return this.text.slice(this.lineStart(this.position(offset).line), offset);
  }

  visualColumn(
    position: LinePosition
  ): number {
    const text = this.line(position.line);
    let column = 0;
    for (let index = 0; index < position.column; index++) {
      column = this.#advance(column, text[index]);
    }

    return column;
  }

  offsetAt(
    line: number,
    visualColumn: number
  ): number | null {
    const text = this.lines[line];
    if (text === undefined) {
      return null;
    }

    let column = 0;
    for (let index = 0; index < text.length; index++) {
      column = this.#advance(column, text[index]);
      if (column > visualColumn) {
        return this.#starts[line] + index;
      }
    }

    return null;
  }

  visualWidth(
    line: number
  ): number {
    return this.visualColumn({
      line,
      column: this.line(line).length
    });
  }

  #blank(
    line: number
  ): boolean {
    return this.lines[line].trim() === "";
  }

  #indentWidth(
    line: number
  ): number {
    const text = this.lines[line];

    return this.visualColumn({
      line,
      column: text.length - text.trimStart().length
    });
  }

  #advance(
    column: number,
    character: string
  ): number {
    const { tabWidth } = this.format;

    return character === "\t" ?
      column + tabWidth - (column % tabWidth) :
      column + 1;
  }
}
