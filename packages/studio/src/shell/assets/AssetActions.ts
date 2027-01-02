// Import Third-party Dependencies
import {
  CATALOG_CREATE,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE,
  CATALOG_DUPLICATE,
  CATALOG_EXPORT,
  CATALOG_READ,
  CATALOG_RENAME,
  CATALOG_REPLACE,
  type CatalogCommandType
} from "@jolly-pixel/asset-server/client";
import { windowToggle } from "@jolly-pixel/editor.host";
import type {
  IconName,
  MenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetSelection } from "../../catalog/AssetSelection.ts";

// CONSTANTS
const kActions = {
  open: {
    label: "Open",
    icon: "file",
    target: "asset",
    commands: []
  },
  "open-window": {
    ...windowToggle(false),
    target: "asset",
    commands: []
  },
  "new-folder": {
    label: "New folder",
    icon: "new-folder",
    title: "New folder",
    target: "anything",
    commands: [CATALOG_CREATE_FOLDER]
  },
  rename: {
    label: "Rename",
    icon: "pencil",
    title: "Rename (F2)",
    target: "one-row",
    commands: [CATALOG_RENAME]
  },
  duplicate: {
    label: "Duplicate",
    icon: "duplicate",
    target: "asset",
    commands: [CATALOG_DUPLICATE]
  },
  delete: {
    label: "Delete",
    icon: "trash",
    title: "Delete (Del)",
    intent: "danger",
    target: "rows",
    commands: [CATALOG_DELETE]
  },
  replace: {
    label: "Replace",
    menuLabel: "Replace…",
    icon: "replace",
    title: "Replace the content with a file",
    target: "asset",
    commands: [CATALOG_REPLACE]
  },
  download: {
    label: "Download",
    icon: "file",
    target: "asset",
    commands: [CATALOG_READ]
  },
  export: {
    label: "Export",
    menuLabel: "Export as ZIP",
    icon: "export",
    title: "Export",
    target: "asset",
    commands: [CATALOG_EXPORT]
  },
  share: {
    label: "Share",
    menuLabel: "Share link…",
    icon: "share",
    title: "Share a view-only link",
    target: "asset",
    commands: []
  }
} satisfies Record<string, AssetActionDefinition>;

type AssetActionTarget = "anything" | "asset" | "one-row" | "rows";

interface AssetActionDefinition {
  label: string;
  menuLabel?: string;
  icon: IconName;
  title?: string;
  intent?: "danger";
  target: AssetActionTarget;
  commands: readonly CatalogCommandType[];
}

export type AssetAction = keyof typeof kActions;

export type AssetLeafAction = {
  [TAction in AssetAction]: typeof kActions[TAction]["target"] extends "asset" ?
    TAction :
    never;
}[AssetAction];

export type AssetMenuItem = MenuItem<AssetAction>;

export interface AssetActionButton {
  id: AssetAction;
  label: string;
  title: string;
  icon: IconName;
  intent?: "danger";
}

export interface AssetActionsOptions {
  sharing: boolean;
  can(command: CatalogCommandType): boolean;
}

export class AssetActions {
  #offered: ReadonlySet<string>;
  #can: (command: CatalogCommandType) => boolean;

  constructor(
    options: AssetActionsOptions
  ) {
    this.#offered = new Set(
      actionIds().filter((action) => action !== "share" || options.sharing)
    );
    this.#can = (command): boolean => options.can(command);
  }

  offers(
    id: string
  ): id is AssetAction {
    return this.#offered.has(id);
  }

  get canCreate(): boolean {
    return this.#can(CATALOG_CREATE);
  }

  get canMove(): boolean {
    return this.#can(CATALOG_RENAME);
  }

  allows(
    action: AssetAction,
    selection: AssetSelection
  ): boolean {
    return this.#offered.has(action) &&
      this.#permits(action) &&
      targets(kActions[action].target, selection);
  }

  menuItems(
    actions: readonly AssetAction[]
  ): AssetMenuItem[] {
    return actions
      .filter((action) => this.#offered.has(action))
      .map((action) => menuItem(action, this.#permits(action)));
  }

  buttons(): AssetActionButton[] {
    const buttons: AssetActionButton[] = [];
    for (const action of actionIds()) {
      const definition: AssetActionDefinition = kActions[action];
      if (this.#offered.has(action) && definition.title !== undefined) {
        buttons.push({
          id: action,
          label: definition.label,
          title: definition.title,
          icon: definition.icon,
          ...(definition.intent === undefined ? {} : { intent: definition.intent })
        });
      }
    }

    return buttons;
  }

  #permits(
    action: AssetAction
  ): boolean {
    const definition: AssetActionDefinition = kActions[action];

    return definition.commands.every(this.#can);
  }
}

function actionIds(): AssetAction[] {
  return Object.keys(kActions).filter(
    (id): id is AssetAction => Object.hasOwn(kActions, id)
  );
}

function menuItem(
  action: AssetAction,
  permitted: boolean
): AssetMenuItem {
  const definition: AssetActionDefinition = kActions[action];

  return {
    id: action,
    label: definition.menuLabel ?? definition.label,
    icon: definition.icon,
    ...(definition.intent === undefined ? {} : { intent: definition.intent }),
    ...(permitted ? {} : { disabled: true })
  };
}

function targets(
  target: AssetActionTarget,
  selection: AssetSelection
): boolean {
  switch (target) {
    case "anything":
      return true;
    case "asset":
      return selection.asset !== null;
    case "one-row":
      return selection.nodeIds.length === 1;
    case "rows":
      return !selection.isEmpty;
    default:
      return target satisfies never;
  }
}
