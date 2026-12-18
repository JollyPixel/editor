// Import Third-party Dependencies
import type { KeyBindingHandlers } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { BlockSelectionStore } from "../../state/index.ts";

export interface SelectionShortcutsOptions {
  selection: Pick<BlockSelectionStore, "selected" | "select">;
}

export function selectionShortcuts(
  options: SelectionShortcutsOptions
): KeyBindingHandlers<"edit.deselect"> {
  const { selection } = options;

  return {
    "edit.deselect": () => {
      if (selection.selected === null) {
        return false;
      }
      selection.select(null);

      return true;
    }
  };
}
