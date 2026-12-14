// Import Third-party Dependencies
import type { KeyBindingHandlers } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { ModelBlocks } from "../../scene/index.ts";
import type { BlockSelectionStore } from "../../state/index.ts";

export interface SelectionShortcutsOptions {
  selection: Pick<BlockSelectionStore, "selected" | "select">;
  blocks: Pick<ModelBlocks, "values">;
  frameBlocks(uuids: Iterable<string>): void;
}

export function selectionShortcuts(
  options: SelectionShortcutsOptions
): KeyBindingHandlers<"edit.deselect" | "view.frame"> {
  const {
    selection,
    blocks
  } = options;

  return {
    "edit.deselect": () => {
      if (selection.selected === null) {
        return false;
      }
      selection.select(null);

      return true;
    },
    "view.frame": () => {
      const { selected } = selection;

      options.frameBlocks(
        selected === null ?
          Array.from(blocks.values(), (block) => block.uuid) :
          [selected]
      );
    }
  };
}
