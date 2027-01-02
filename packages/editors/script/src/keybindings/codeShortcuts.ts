// Import Third-party Dependencies
import type { KeyBindingHandlers } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { CodeBars } from "../panes/code/bars/CodeBars.ts";
import type { KeyCommand } from "../text/EditingKeys.ts";
import {
  commentToggle,
  deleteLines,
  duplicateLines,
  moveLinesDown,
  moveLinesUp
} from "../text/LineCommands.ts";
import type { CodeAction } from "./codeActions.ts";

export interface CodeShortcutsOptions {
  commentPrefix(): string | null;
  edit(command: KeyCommand): boolean;
  search(run: () => void): boolean;
  bars: Pick<CodeBars, "open" | "step">;
}

export function codeShortcuts(
  options: CodeShortcutsOptions
): KeyBindingHandlers<CodeAction> {
  const { edit, search, bars } = options;

  return {
    "line.comment": () => {
      const prefix = options.commentPrefix();

      return prefix !== null && edit(commentToggle(prefix));
    },
    "line.moveUp": () => edit(moveLinesUp),
    "line.moveDown": () => edit(moveLinesDown),
    "line.duplicate": () => edit(duplicateLines),
    "line.delete": () => edit(deleteLines),
    "search.find": () => search(() => bars.open("find")),
    "search.replace": () => search(() => bars.open("replace")),
    "search.next": () => search(() => bars.step(1)),
    "search.previous": () => search(() => bars.step(-1)),
    "search.line": () => search(() => bars.open("line"))
  };
}
