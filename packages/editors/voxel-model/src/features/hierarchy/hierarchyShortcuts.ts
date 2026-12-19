// Import Third-party Dependencies
import type { KeyBindingHandlers } from "@jolly-pixel/controls";
import {
  BlockFlip,
  type ModelTreeReader
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { ModelHierarchy } from "../../model/ModelHierarchy.ts";
import { duplicateName } from "../../model/nodeNames.ts";
import type {
  BlockSelectionStore,
  TabStore
} from "../../state/index.ts";

export interface HierarchyShortcutsOptions {
  hierarchy: Pick<ModelHierarchy, "editable" | "duplicate" | "remove">;
  tree: ModelTreeReader;
  selection: Pick<BlockSelectionStore, "selected" | "select">;
  tab: Pick<TabStore, "active">;
}

export function hierarchyShortcuts(
  options: HierarchyShortcutsOptions
): KeyBindingHandlers<"edit.duplicate" | "edit.delete"> {
  const {
    hierarchy,
    tree,
    selection,
    tab
  } = options;

  function editableSelection(): string | null {
    const { selected } = selection;

    return selected !== null &&
      tab.active === "texture" &&
      hierarchy.editable ?
      selected :
      null;
  }

  return {
    "edit.duplicate": () => {
      const id = editableSelection();
      const source = id === null ? undefined : tree.nodes.get(id);
      if (source === undefined) {
        return false;
      }

      const duplicateId = hierarchy.duplicate(source.id, {
        name: tree.nodes.blockNamesUnder(source.parentId).free(
          duplicateName(source.name)
        ),
        includeChildren: true,
        mirrorAxes: BlockFlip.none
      });
      if (duplicateId === null) {
        return false;
      }
      selection.select(duplicateId);

      return true;
    },
    "edit.delete": () => {
      const id = editableSelection();
      if (id === null) {
        return false;
      }

      if (!hierarchy.remove(id, { withChildren: true })) {
        return false;
      }
      selection.select(null);

      return true;
    }
  };
}
