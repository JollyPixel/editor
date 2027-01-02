// Import Third-party Dependencies
import {
  TextEdit,
  type TextChange
} from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import {
  shiftLines,
  type KeyCommand,
  type KeyEdit
} from "./EditingKeys.ts";
import { ScriptCaret } from "./ScriptCaret.ts";
import { TextLines } from "./TextLines.ts";

// CONSTANTS
const kLeadingSpace = /^[\t ]*/;

export function commentToggle(
  prefix: string
): KeyCommand {
  return (lines, caret) => {
    const selected = lines.selectedBy(caret).map((line) => lines.line(line));
    const written = selected.filter((line) => line.trim() !== "");
    const targets = written.length > 0 ? written : selected;
    const commented = targets.every((line) => line.trimStart().startsWith(prefix));
    const column = Math.min(...targets.map(indentLength));

    return shiftLines(lines, caret, (line, at): TextChange[] => {
      if (line.trim() === "" && written.length > 0) {
        return [];
      }
      if (!commented) {
        return [{ at: at + column, insert: `${prefix} ` }];
      }
      const start = indentLength(line);
      const spaced = line.startsWith(`${prefix} `, start);

      return [{ at: at + start, delete: spaced ? `${prefix} ` : prefix }];
    });
  };
}

export function moveLinesUp(
  lines: TextLines,
  caret: ScriptCaret
): KeyEdit | null {
  const { first, last } = lines.selectedBy(caret);
  if (first === 0) {
    return null;
  }

  const above = lines.line(first - 1);
  const shift = above.length + 1;

  return {
    edit: new TextEdit([
      { at: lines.lineStart(first - 1), delete: `${above}\n` },
      { at: lines.lineEnd(last) - shift, insert: `\n${above}` }
    ]),
    caret: new ScriptCaret(caret.anchor - shift, caret.head - shift)
  };
}

export function moveLinesDown(
  lines: TextLines,
  caret: ScriptCaret
): KeyEdit | null {
  const { first, last } = lines.selectedBy(caret);
  if (last === lines.count - 1) {
    return null;
  }

  const below = lines.line(last + 1);
  const shift = below.length + 1;

  return {
    edit: new TextEdit([
      { at: lines.lineEnd(last), delete: `\n${below}` },
      { at: lines.lineStart(first), insert: `${below}\n` }
    ]),
    caret: new ScriptCaret(caret.anchor + shift, caret.head + shift)
      .clamp(lines.text.length)
  };
}

export function duplicateLines(
  lines: TextLines,
  caret: ScriptCaret
): KeyEdit {
  const { first, last } = lines.selectedBy(caret);
  const end = lines.lineEnd(last);
  const copy = `\n${lines.text.slice(lines.lineStart(first), end)}`;

  return {
    edit: TextEdit.insertion(end, copy),
    caret: new ScriptCaret(caret.anchor + copy.length, caret.head + copy.length)
      .clamp(lines.text.length + copy.length)
  };
}

export function deleteLines(
  lines: TextLines,
  caret: ScriptCaret
): KeyEdit {
  const { first, last } = lines.selectedBy(caret);
  const { column } = lines.position(caret.head);
  const followed = last < lines.count - 1;
  const start = followed ?
    lines.lineStart(first) :
    Math.max(lines.lineStart(first) - 1, 0);
  const end = lines.lineEnd(last) + (followed ? 1 : 0);
  const edit = TextEdit.deletion(start, lines.text.slice(start, end));
  const left = new TextLines(edit.applyTo(lines.text));

  return {
    edit,
    caret: ScriptCaret.collapsed(left.clampedOffset({
      line: first,
      column
    }))
  };
}

function indentLength(
  line: string
): number {
  return kLeadingSpace.exec(line)?.[0].length ?? 0;
}
