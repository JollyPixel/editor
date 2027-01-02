// Import Third-party Dependencies
import type { TextFormat } from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import type { KeyCommand } from "#src/text/EditingKeys.ts";
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { TextLines } from "#src/text/TextLines.ts";

export function press(
  marked: string,
  command: KeyCommand,
  format?: TextFormat
): string | null {
  const text = marked.replace(/[|^]/g, "");
  const head = marked.replaceAll("^", "").indexOf("|");
  const anchor = marked.includes("^") ? marked.replaceAll("|", "").indexOf("^") : head;
  const pressed = command(new TextLines(text, format), new ScriptCaret(anchor, head));
  if (pressed === null) {
    return null;
  }

  const { edit, caret } = pressed;
  const marks = caret.collapsed ? ["|", ""] : ["^", "|"];
  const [first, last] = caret.backward ? marks.toReversed() : marks;
  const result = edit.applyTo(text);

  return result.slice(0, caret.start) + first + result.slice(caret.start, caret.end) + last +
    result.slice(caret.end);
}
