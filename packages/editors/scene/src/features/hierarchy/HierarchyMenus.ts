// Import Third-party Dependencies
import type {
  MenuEntry,
  MenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { EMPTY_ACTOR_ICON } from "../../components/SceneComponents.ts";
import type { ActorRole } from "../../editing/InstanceOverrides.ts";
import type { SceneClipboard } from "../../editing/SceneClipboard.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import {
  addComponentEntries,
  type AddComponentAction
} from "./addComponentEntries.ts";
import {
  FOLDER_ICON,
  PREFAB_ICON,
  TEMPLATE_ICON
} from "./HierarchyRows.ts";
import {
  placeTemplateBranch,
  type PlaceTemplateAction
} from "./placeTemplateEntries.ts";
import {
  openTemplateItem,
  SELECT_INSTANCES_ITEM,
  shareTemplateItem,
  type TemplateMenuAction
} from "../templates/templateMenuItems.ts";

export type ActorAddAction = "add-actor" | "add-instance";
export type AddAction = ActorAddAction | "add-folder";
export type OverrideAction = "revert-overrides" | "apply-to-source";
export type PlaceAction = AddAction | PlaceTemplateAction;
export type TemplateAction = TemplateMenuAction | "create-template" | "unpack";
export type LockAction = "lock" | "unlock";
export type ClipboardAction = "copy" | "paste";
export type RowAction =
  | "rename"
  | "duplicate"
  | "delete"
  | ClipboardAction
  | LockAction
  | OverrideAction
  | TemplateAction
  | PlaceAction
  | AddComponentAction;
export type ComponentAction = "duplicate" | "delete" | "revert-overrides" | ClipboardAction;
export type BackgroundAction = PlaceAction | "paste";
export type AnchorAction = ActorAddAction | PlaceTemplateAction | "show-in-asset";
export type TreeAction = "expand-all" | "collapse-all";

type MenuEditing = Pick<
  SceneEditing,
  | "access"
  | "overrides"
  | "document"
  | "components"
  | "libraries"
  | "assetSlots"
  | "templates"
  | "clipboard"
>;
type PlaceEditing = Pick<SceneEditing, "access" | "libraries" | "assetSlots">;

// CONSTANTS
const kOverrideItems = {
  "revert-overrides": {
    id: "revert-overrides",
    label: "Revert overrides",
    icon: "revert"
  },
  "apply-to-source": {
    id: "apply-to-source",
    label: "Apply overrides to prefab",
    icon: "asset-export"
  }
} satisfies { [TAction in OverrideAction]: MenuItem<TAction>; };
const kOverrideActions: Readonly<Record<ActorRole, readonly OverrideAction[]>> = {
  own: [],
  instance: ["revert-overrides", "apply-to-source"],
  inner: ["revert-overrides"]
};
export const ACTOR_ADD_ENTRIES: readonly MenuItem<ActorAddAction>[] = [
  {
    id: "add-actor",
    label: "Actor",
    icon: EMPTY_ACTOR_ICON
  },
  {
    id: "add-instance",
    label: "Scene instance…",
    icon: PREFAB_ICON
  }
];
export const ADD_ENTRIES: readonly MenuItem<AddAction>[] = [
  ...ACTOR_ADD_ENTRIES,
  {
    id: "add-folder",
    label: "Folder",
    icon: FOLDER_ICON
  }
];
export const TREE_ENTRIES: readonly MenuEntry<TreeAction>[] = [
  {
    id: "expand-all",
    label: "Expand all"
  },
  {
    id: "collapse-all",
    label: "Collapse all"
  }
];

export function placeEntries<TAction extends AddAction>(
  editing: PlaceEditing,
  entries: readonly MenuItem<TAction>[]
): MenuEntry<TAction | PlaceTemplateAction>[] {
  const disabled = !editing.access.can("hierarchy");

  return [
    ...entries.map((entry) => {
      return {
        ...entry,
        disabled
      };
    }),
    placeTemplateBranch(editing.libraries, editing.assetSlots, disabled)
  ];
}

export function backgroundEntries(
  editing: PlaceEditing & Pick<SceneEditing, "clipboard">
): MenuEntry<BackgroundAction>[] {
  return [
    ...placeEntries(editing, ADD_ENTRIES),
    "separator",
    pasteItem(editing.clipboard)
  ];
}

export function rowEntries(
  editing: MenuEditing,
  id: string,
  folder: boolean
): MenuEntry<RowAction>[] {
  const { access } = editing;
  const role = editing.overrides.role(id);
  const rename: MenuItem<RowAction> = {
    id: "rename",
    label: "Rename",
    icon: "action-rename",
    disabled: !access.can("hierarchy", id)
  };
  const overrides = overrideEntries(editing, id, role);
  if (role === "inner") {
    return [rename, "separator", ...overrides];
  }

  const { tree } = editing.document;
  const hierarchy = access.can("hierarchy");
  const template = templateEntries(editing, id);
  const addComponent: MenuEntry<RowAction>[] = folder ? [] : [{
    id: "group:add-component",
    label: "Add component",
    icon: "plus",
    disabled: !access.can("components") || !tree.canHoldComponents(id),
    items: addComponentEntries(editing.components)
  }];

  return [
    {
      id: "group:add-child",
      label: "Add child",
      icon: "plus",
      disabled: !hierarchy || !tree.canContain(id),
      items: placeEntries(editing, ADD_ENTRIES)
    },
    ...addComponent,
    "separator",
    rename,
    {
      id: "duplicate",
      label: "Duplicate",
      icon: "duplicate",
      disabled: !hierarchy
    },
    copyItem(editing.clipboard),
    pasteItem(editing.clipboard),
    lockEntry(editing, id),
    ...template.length === 0 ? [] : ["separator" as const, ...template],
    ...overrides.length === 0 ? [] : ["separator" as const, ...overrides],
    "separator",
    {
      id: "delete",
      label: "Delete",
      icon: "trash",
      intent: "danger",
      disabled: !hierarchy
    }
  ];
}

export function componentEntries(
  editing: Pick<SceneEditing, "access" | "overrides" | "clipboard">,
  componentId: string
): MenuEntry<ComponentAction>[] {
  const { access, overrides, clipboard } = editing;
  if (overrides.role(componentId) === "inner") {
    return [{
      ...kOverrideItems["revert-overrides"],
      disabled: !access.can("instances") || !overrides.componentOverridden(componentId)
    }];
  }

  const disabled = !access.can("components");

  return [
    {
      id: "duplicate",
      label: "Duplicate",
      icon: "duplicate",
      disabled
    },
    copyItem(clipboard),
    pasteItem(clipboard),
    "separator",
    {
      id: "delete",
      label: "Remove",
      icon: "trash",
      intent: "danger",
      disabled
    }
  ];
}

function copyItem(
  clipboard: Pick<SceneClipboard, "canCopy">
): MenuItem<"copy"> {
  return {
    id: "copy",
    label: "Copy",
    icon: "copy",
    disabled: !clipboard.canCopy
  };
}

function pasteItem(
  clipboard: Pick<SceneClipboard, "canPaste">
): MenuItem<"paste"> {
  return {
    id: "paste",
    label: "Paste",
    icon: "paste",
    disabled: !clipboard.canPaste
  };
}

function lockEntry(
  { document: { tree }, access }: MenuEditing,
  id: string
): MenuItem<LockAction> {
  const holdsLock = tree.holdsLock(id);

  return {
    id: holdsLock ? "unlock" : "lock",
    label: holdsLock ? "Unlock" : "Lock",
    icon: "lock",
    disabled: !access.can("hierarchy", id) || (tree.isLocked(id) && !holdsLock)
  };
}

function templateEntries(
  editing: MenuEditing,
  id: string
): MenuEntry<TemplateAction>[] {
  const { document: { tree }, access, templates } = editing;
  const node = tree.template(id);
  if (node !== undefined) {
    return [shareTemplateItem(node.exported === true, !access.can("hierarchy"))];
  }

  const reference = tree.actor(id)?.template;
  if (reference === undefined) {
    return tree.folder(id) === undefined ? [{
      id: "create-template",
      label: "Create template",
      icon: TEMPLATE_ICON,
      disabled: !templates.canCreateFrom(id)
    }] : [];
  }

  return [
    openTemplateItem(templates, editing.assetSlots, reference),
    SELECT_INSTANCES_ITEM,
    {
      id: "unpack",
      label: "Unpack",
      icon: "duplicate",
      disabled: !templates.canUnpack(id)
    }
  ];
}

function overrideEntries(
  editing: Pick<SceneEditing, "access" | "overrides">,
  id: string,
  role: ActorRole
): MenuEntry<OverrideAction>[] {
  const { overrides } = editing;
  const overridden = overrides.actorOverridden(id);

  return kOverrideActions[role].map((action) => {
    const allowed = action === "apply-to-source" ?
      overrides.canApplyToSource(id) :
      editing.access.can("instances");

    return {
      ...kOverrideItems[action],
      ...action === "apply-to-source" ? { label: overrides.applyLabel(id) } : {},
      disabled: !overridden || !allowed
    };
  });
}
