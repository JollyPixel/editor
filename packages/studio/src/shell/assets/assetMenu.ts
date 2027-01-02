// Import Third-party Dependencies
import type {
  MenuBranch,
  MenuEntry,
  MenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetKindSet } from "../../catalog/AssetKindSet.ts";
import type { AssetSelection } from "../../catalog/AssetSelection.ts";
import type { AssetLeafData } from "../../catalog/AssetTreeModel.ts";
import type {
  AssetAction,
  AssetActions,
  AssetMenuItem
} from "./AssetActions.ts";

// CONSTANTS
const kNewAssetActionPrefix = "new-asset:";
const kExportMenuId = "export-as";
const kArchiveLabel = "ZIP archive";
export const TREE_OPTIONS_MENU: readonly MenuItem<TreeAction>[] = [
  {
    id: "expand-all",
    label: "Expand all"
  },
  {
    id: "collapse-all",
    label: "Collapse all"
  }
];

export type TreeAction = "expand-all" | "collapse-all";
export type NewAssetAction = `${typeof kNewAssetActionPrefix}${string}`;
export type AssetMenuAction = AssetAction | NewAssetAction;

export function isNewAssetAction(
  action: AssetMenuAction
): action is NewAssetAction {
  return action.startsWith(kNewAssetActionPrefix);
}

export function newAssetKind(
  action: NewAssetAction
): string {
  return action.slice(kNewAssetActionPrefix.length);
}

export function assetMenu(
  selection: AssetSelection,
  kinds: AssetKindSet,
  actions: AssetActions
): MenuEntry<AssetMenuAction>[] {
  if (selection.asset !== null) {
    return [
      ...actions.menuItems(["open", "open-window"]),
      "separator",
      ...actions.menuItems(["rename", "duplicate", "replace"]),
      ...exportEntries(selection.asset, kinds, actions),
      ...actions.menuItems(["share"]),
      "separator",
      ...actions.menuItems(["delete"])
    ];
  }

  const creation: MenuEntry<AssetMenuAction>[] = [
    ...actions.menuItems(["new-folder"]),
    {
      id: "new-asset",
      label: "New asset",
      icon: "plus",
      disabled: !actions.canCreate,
      items: newAssetMenu(kinds)
    }
  ];
  if (selection.isEmpty) {
    return creation;
  }
  if (selection.isFolder) {
    return [
      ...creation,
      "separator",
      ...actions.menuItems(["rename"]),
      "separator",
      ...actions.menuItems(["delete"])
    ];
  }

  return actions.menuItems(["delete"]);
}

export function offersButton(
  action: AssetAction,
  selection: AssetSelection,
  kinds: AssetKindSet,
  actions: AssetActions
): boolean {
  const choices = actionChoices(action, selection, kinds, actions);

  return choices === null ?
    actions.allows(action, selection) :
    choices.some((choice) => choice !== "separator" && choice.disabled !== true);
}

export function actionChoices(
  action: AssetAction,
  selection: AssetSelection,
  kinds: AssetKindSet,
  actions: AssetActions
): readonly MenuEntry<AssetAction>[] | null {
  if (action !== "export" || selection.asset === null) {
    return null;
  }

  const [entry] = exportEntries(selection.asset, kinds, actions);

  return entry?.items ?? null;
}

function exportEntries(
  asset: AssetLeafData,
  kinds: AssetKindSet,
  actions: AssetActions
): Array<AssetMenuItem | MenuBranch<AssetAction>> {
  const archive = actions.menuItems(["export"]);
  if (!kinds.storesOneFile(asset.kind)) {
    return archive;
  }

  const choices = [
    ...actions.menuItems(["download"]).map((item): AssetMenuItem => {
      return {
        ...item,
        label: asset.path.name,
        icon: kinds.kindIcon(asset.kind)
      };
    }),
    ...archive.map((item): AssetMenuItem => {
      return {
        ...item,
        label: kArchiveLabel,
        icon: "archive"
      };
    })
  ];

  return [
    {
      id: kExportMenuId,
      label: "Export",
      icon: "export",
      ...(choices.every((choice) => choice.disabled === true) ? { disabled: true } : {}),
      items: choices
    }
  ];
}

export function newAssetMenu(
  kinds: AssetKindSet
): MenuItem<NewAssetAction>[] {
  return kinds.entries
    .filter((entry) => entry.creatable !== false)
    .map((entry) => {
      return {
        id: `${kNewAssetActionPrefix}${entry.kind}`,
        label: entry.label,
        icon: kinds.kindIcon(entry.kind)
      };
    });
}
