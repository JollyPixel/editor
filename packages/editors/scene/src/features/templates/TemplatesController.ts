// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";
import type { SceneTemplateReferenceJSON } from "@jolly-pixel/asset.scene/client";
import {
  MenuSession,
  SubscriptionController,
  type JollyActivateDetail,
  type JollyRenameDetail,
  type MenuEntry,
  type TreeNode
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { TEMPLATE_ICON } from "../hierarchy/HierarchyRows.ts";
import {
  TemplateRows,
  type TemplateRow
} from "./TemplateRows.ts";
import {
  openTemplateItem,
  runTemplateMenuAction,
  SELECT_INSTANCES_ITEM,
  shareTemplateItem,
  type TemplateMenuAction
} from "./templateMenuItems.ts";

export type TemplateRowAction =
  | TemplateMenuAction
  | "place"
  | "rename"
  | "duplicate"
  | "delete"
  | "open-library"
  | "remove-library";
export type TemplatePaneAction = "new-template" | "add-library";

export interface TemplatesView {
  beginRename(id: string): void;
}

export class TemplatesController {
  #host: ReactiveControllerHost;
  #view: TemplatesView;
  #connection: SubscriptionController<SceneEditing>;
  #rows = TemplateRows.EMPTY;

  #rebuild = (): void => {
    const editing = this.#connection.current;
    if (editing !== null) {
      this.#rows = TemplateRows.read({
        tree: editing.document.tree,
        libraries: editing.libraries,
        naming: editing.assetSlots,
        renamable: editing.access.can("hierarchy")
      });
    }
    this.#host.requestUpdate();
  };

  constructor(
    host: ReactiveControllerHost,
    view: TemplatesView
  ) {
    this.#host = host;
    this.#view = view;
    this.#connection = new SubscriptionController(host, (editing) => {
      this.#rebuild();

      return [
        editing.libraries.subscribe("change", this.#rebuild),
        editing.access.subscribe(this.#rebuild),
        editing.assetSlots.subscribe(this.#rebuild)
      ];
    });
  }

  get nodes(): TreeNode[] {
    return this.#rows.roots;
  }

  get empty(): boolean {
    return this.#rows.empty;
  }

  get expanded(): string[] {
    return [...this.#rows.libraryIds()];
  }

  get canCreate(): boolean {
    return this.#connection.current?.access.can("hierarchy") ?? false;
  }

  attach(
    editing: SceneEditing
  ): void {
    this.#connection.attach(editing);
  }

  readonly createTemplate = (): void => {
    const editing = this.#connection.current;
    const id = editing?.templates.create() ?? null;
    if (id !== null) {
      this.#view.beginRename(id);
    }
  };

  readonly addLibrary = async(): Promise<void> => {
    const editing = this.#connection.current;
    const scene = await editing?.assetSlots.pickScene() ?? null;
    if (editing !== null && scene !== null) {
      editing.libraries.add(scene.id);
    }
  };

  readonly handleActivate = (
    event: CustomEvent<JollyActivateDetail>
  ): void => {
    const row = this.#rows.row(event.detail.id);
    if (row?.kind !== "template") {
      return;
    }
    if (row.local) {
      this.#connection.current?.templates.open(row.reference);
    }
    else {
      this.#place(row.reference);
    }
  };

  readonly handleRename = (
    event: CustomEvent<JollyRenameDetail>
  ): void => {
    const row = this.#rows.row(event.detail.id);
    if (row?.kind === "template" && row.local) {
      this.#connection.current?.actions.rename(row.reference.id, event.detail.name);
    }
  };

  paneMenu(): MenuSession {
    const disabled = !this.canCreate;
    const entries: MenuEntry<TemplatePaneAction>[] = [
      {
        id: "new-template",
        label: "New template",
        icon: TEMPLATE_ICON,
        disabled
      },
      {
        id: "add-library",
        label: "Use templates from a scene…",
        icon: "plus"
      }
    ];

    return MenuSession.from(entries, async(action) => {
      if (action === "new-template") {
        this.createTemplate();
      }
      else {
        await this.addLibrary();
      }
    });
  }

  openMenu(
    id: string | null
  ): MenuSession {
    const editing = this.#connection.current;
    const row = id === null ? null : this.#rows.row(id);
    if (editing === null || row === null) {
      return this.paneMenu();
    }

    return MenuSession.from(rowEntries(editing, row), (action) => this.#run(editing, row, action));
  }

  #place(
    reference: SceneTemplateReferenceJSON
  ): void {
    const editing = this.#connection.current;
    editing?.templates.place(reference, editing.isolation.templateId);
  }

  #run(
    editing: SceneEditing,
    row: TemplateRow,
    action: TemplateRowAction
  ): void {
    const { templates, assetSlots, libraries } = editing;
    if (row.kind === "library") {
      if (action === "open-library") {
        assetSlots.open?.(row.scene);
      }
      else if (action === "remove-library") {
        libraries.remove(row.scene.id);
      }

      return;
    }

    const { reference } = row;
    switch (action) {
      case "place":
        this.#place(reference);
        break;
      case "rename":
        this.#view.beginRename(reference.id);
        break;
      case "duplicate":
        templates.duplicate(reference.id);
        break;
      case "delete":
        templates.remove(reference.id);
        break;
      case "open-library":
      case "remove-library":
        break;
      default:
        runTemplateMenuAction(templates, action, reference);
    }
  }
}

function rowEntries(
  editing: Pick<SceneEditing, "access" | "assetSlots" | "libraries" | "templates">,
  row: TemplateRow
): MenuEntry<TemplateRowAction>[] {
  const { access, assetSlots, libraries, templates } = editing;
  const hierarchy = access.can("hierarchy");
  if (row.kind === "library") {
    return [
      {
        id: "open-library",
        label: `Open ${assetSlots.name(row.scene)}`,
        icon: "view-frame",
        disabled: assetSlots.open === null
      },
      {
        id: "remove-library",
        label: "Remove from the list",
        icon: "trash",
        disabled: !row.pinned
      }
    ];
  }

  const shared: MenuEntry<TemplateRowAction>[] = [
    {
      id: "place",
      label: "Place instance",
      icon: TEMPLATE_ICON,
      disabled: !hierarchy
    },
    openTemplateItem(templates, assetSlots, row.reference),
    SELECT_INSTANCES_ITEM
  ];
  if (!row.local) {
    return shared;
  }

  return [
    ...shared,
    "separator",
    {
      id: "rename",
      label: "Rename",
      icon: "action-rename",
      disabled: !hierarchy
    },
    {
      id: "duplicate",
      label: "Duplicate",
      icon: "duplicate",
      disabled: !hierarchy
    },
    shareTemplateItem(libraries.find(row.reference)?.exported === true, !hierarchy),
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
