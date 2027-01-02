// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  MenuSession,
  SubscriptionController,
  type JollyRenameDetail,
  type JollyReparentDetail,
  type JollySelectDetail,
  type JollyToggleExpandDetail,
  type JollyToggleLockDetail,
  type JollyToggleVisibleDetail,
  type MenuItem,
  type TreeNode
} from "@jolly-pixel/ui";
import type {
  SceneAnchorJSON,
  SceneChange,
  SceneCommand
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import type { ActorAnchor } from "../../state/AnchorPicks.ts";
import type { ComponentFocus } from "../../state/SelectionStore.ts";
import {
  addedComponentType,
  isAddComponentAction
} from "./addComponentEntries.ts";
import {
  ACTOR_ADD_ENTRIES,
  ADD_ENTRIES,
  TREE_ENTRIES,
  backgroundEntries,
  componentEntries,
  placeEntries,
  rowEntries,
  type AddAction,
  type AnchorAction,
  type ClipboardAction,
  type PlaceAction,
  type RowAction
} from "./HierarchyMenus.ts";
import {
  isPlaceTemplateAction,
  placedTemplate
} from "./placeTemplateEntries.ts";
import { HierarchyRows } from "./HierarchyRows.ts";
import {
  runTemplateMenuAction,
  type TemplateMenuAction
} from "../templates/templateMenuItems.ts";
import { TreeExpansion } from "./TreeExpansion.ts";

export interface HierarchyView {
  beginRename(id: string): void;
  reveal(id: string): void;
  show(ids: Iterable<string>): void;
  showPane(): void;
}

export class HierarchyController {
  static #placedRow(
    command: SceneCommand
  ): string | null {
    switch (command.action) {
      case "node-added":
        return command.nodes[0]?.id ?? null;
      case "node-moved":
        return command.id;
      case "component-added":
        return HierarchyRows.componentRowId(command.component.id);
      default:
        return null;
    }
  }

  #host: ReactiveControllerHost;
  #view: HierarchyView;
  #connection: SubscriptionController<SceneEditing>;
  #rows = HierarchyRows.EMPTY;
  #expansion = new TreeExpansion();

  #rebuild = (): void => {
    const editing = this.#connection.current;
    if (editing !== null) {
      this.#rows = HierarchyRows.read(editing.document.tree, {
        marks: editing.presence.selections,
        components: editing.components,
        naming: editing.assetSlots,
        assets: editing.assets,
        loadable: editing.assetSlots,
        live: editing.live,
        access: editing.access,
        templates: editing.libraries,
        scope: editing.isolation.templateId
      });
    }
    this.#host.requestUpdate();
  };

  #onChange = (
    change: SceneChange
  ): void => {
    this.#rebuild();
    const id = HierarchyController.#placedRow(change.command);
    if (id !== null) {
      this.#expansion.reveal(this.#rows.ancestorIds(id));
    }
  };

  #onSelection = (): void => {
    const { selected } = this;
    for (const id of selected) {
      this.#expansion.reveal(this.#rows.ancestorIds(id));
    }
    this.#host.requestUpdate();
    this.#view.show(selected);
  };

  #onIsolation = (): void => {
    this.#expansion.clear();
    this.#rebuild();
    const scope = this.#connection.current?.isolation.templateId ?? null;
    if (scope !== null) {
      this.#expansion.expand(scope);
      this.#view.showPane();
    }
  };

  #onAnchorPick = (
    picked: ActorAnchor
  ): void => {
    const id = HierarchyRows.anchorRowId(picked);
    this.#expansion.reveal(this.#rows.ancestorIds(id));
    this.#host.requestUpdate();
    this.#view.reveal(id);
  };

  constructor(
    host: ReactiveControllerHost,
    view: HierarchyView
  ) {
    this.#host = host;
    this.#view = view;
    this.#connection = new SubscriptionController(host, (editing) => {
      const {
        document,
        access,
        selection,
        anchorPicks,
        presence,
        live,
        assetSlots
      } = editing;
      this.#rebuild();

      return [
        document.subscribe("change", this.#onChange),
        document.subscribe("reset", this.#rebuild),
        access.subscribe(this.#rebuild),
        editing.overrides.subscribe(this.#rebuild),
        selection.subscribe("change", this.#onSelection),
        anchorPicks.subscribe("pick", this.#onAnchorPick),
        presence.subscribe("selectionsChange", this.#rebuild),
        live.subscribe("anchorsChange", this.#rebuild),
        live.subscribe("actorsChange", this.#rebuild),
        assetSlots.subscribe(this.#rebuild),
        editing.isolation.subscribe("change", this.#onIsolation),
        editing.libraries.subscribe("change", this.#rebuild)
      ];
    });
  }

  get nodes(): TreeNode[] {
    return this.#rows.roots;
  }

  get selected(): string[] {
    const selection = this.#connection.current?.selection;
    if (selection === undefined) {
      return [];
    }

    const { focused } = selection;

    return focused === null ?
      [...selection.ids] :
      [HierarchyRows.componentRowId(focused.componentId)];
  }

  get expanded(): string[] {
    return this.#expansion.expanded(this.#rows.ids());
  }

  get hasSelection(): boolean {
    return this.#connection.current?.actions.canEditSelection() ?? false;
  }

  get canAdd(): boolean {
    return this.#connection.current?.access.can("hierarchy") ?? false;
  }

  get isolatedTemplate(): string | null {
    const editing = this.#connection.current;
    const id = editing?.isolation.templateId ?? null;

    return id === null ? null : editing?.document.tree.template(id)?.name ?? null;
  }

  readonly leaveTemplate = (): void => {
    this.#connection.current?.templates.done();
  };

  get reorderable(): boolean {
    const access = this.#connection.current?.access;

    return access !== undefined &&
      (access.can("hierarchy") || access.can("components"));
  }

  attach(
    editing: SceneEditing
  ): void {
    this.#expansion.clear();
    this.#connection.attach(editing);
  }

  readonly handleSelect = (
    event: CustomEvent<JollySelectDetail>
  ): void => {
    const selection = this.#connection.current?.selection;
    if (selection === undefined) {
      return;
    }

    const { selected, id } = event.detail;
    const row = id === null || !selected.includes(id) ?
      null :
      this.#rows.row(id);
    if (row?.kind === "component") {
      selection.focus(row.focus);
    }
    else {
      selection.select(selected.filter(
        (rowId) => this.#rows.row(rowId)?.kind === "node"
      ));
    }
  };

  readonly handleToggleExpand = (
    event: CustomEvent<JollyToggleExpandDetail>
  ): void => {
    const { id, expanded } = event.detail;
    if (expanded) {
      this.#expansion.expand(id);
    }
    else {
      this.#expansion.collapse(id);
    }
    this.#host.requestUpdate();
  };

  readonly handleRename = (
    event: CustomEvent<JollyRenameDetail>
  ): void => {
    this.#connection.current?.actions.rename(
      event.detail.id,
      event.detail.name
    );
  };

  readonly handleToggleVisible = (
    event: CustomEvent<JollyToggleVisibleDetail>
  ): void => {
    this.#connection.current?.actions.changeVisibility(
      event.detail.id,
      event.detail.visible
    );
  };

  readonly handleToggleLock = (
    event: CustomEvent<JollyToggleLockDetail>
  ): void => {
    this.#connection.current?.actions.lock(
      event.detail.id,
      event.detail.locked
    );
  };

  readonly acceptDrop = (
    detail: JollyReparentDetail
  ): boolean => {
    const access = this.#connection.current?.access;
    const dragsComponent = detail.movedIds.some(
      (id) => this.#rows.row(id)?.kind === "component"
    );

    return access !== undefined &&
      access.can(dragsComponent ? "components" : "hierarchy") &&
      this.#rows.accepts(detail);
  };

  readonly handleReparent = (
    event: CustomEvent<JollyReparentDetail>
  ): void => {
    const editing = this.#connection.current;
    const drop = this.#rows.drop(event.detail);
    if (editing === null || drop === null) {
      return;
    }

    if (drop.kind === "component") {
      editing.actions.moveComponent(drop.move.id, drop.move.beforeId);
    }
    else {
      editing.actions.move(drop.moves);
    }
  };

  readonly duplicateSelected = (): void => {
    this.#connection.current?.actions.duplicateSelection();
  };

  readonly deleteSelected = (): void => {
    this.#connection.current?.actions.removeSelection();
  };

  addMenu(): MenuSession {
    const editing = this.#connection.current;
    if (editing === null) {
      return MenuSession.EMPTY;
    }

    return MenuSession.from(
      placeEntries(editing, ADD_ENTRIES),
      (action) => this.#add(action, null)
    );
  }

  treeMenu(): MenuSession {
    return MenuSession.from(TREE_ENTRIES, (action) => {
      switch (action) {
        case "expand-all":
          this.#expansion.reveal(this.#rows.branchIds());
          break;
        case "collapse-all":
          this.#expansion.clear();
          break;
      }
      this.#host.requestUpdate();
    });
  }

  openMenu(
    id: string | null
  ): MenuSession {
    const editing = this.#connection.current;
    if (editing === null) {
      return MenuSession.EMPTY;
    }
    if (id === null) {
      return this.#backgroundMenu(editing);
    }
    const row = this.#rows.row(id);
    if (row?.kind === "anchor") {
      return this.#anchorMenu(editing, row.anchor, row.inner);
    }
    if (row?.kind === "component") {
      return this.#componentMenu(editing, row.focus);
    }
    if (editing.selection.focused !== null || !editing.selection.has(id)) {
      editing.selection.select([id]);
    }

    return MenuSession.forRow(
      rowEntries(editing, id, row?.folder === true),
      () => editing.overrides.exists(id),
      (action) => this.#runRow(action, id)
    );
  }

  #backgroundMenu(
    editing: SceneEditing
  ): MenuSession {
    return MenuSession.from(backgroundEntries(editing), async(action) => {
      if (action === "paste") {
        await editing.clipboard.pasteFromSystem(editing.clipboard.atRoot);
      }
      else {
        await this.#add(action, null);
      }
    });
  }

  #componentMenu(
    editing: SceneEditing,
    focus: ComponentFocus
  ): MenuSession {
    const { componentId } = focus;
    editing.selection.focus(focus);

    return MenuSession.forRow(
      componentEntries(editing, componentId),
      () => editing.live.componentEntry(componentId) !== null,
      async(action) => {
        switch (action) {
          case "duplicate":
            this.duplicateSelected();
            break;
          case "copy":
          case "paste":
            await this.#runClipboard(action);
            break;
          case "delete":
            this.deleteSelected();
            break;
          case "revert-overrides":
            editing.overrides.revertComponent(componentId);
            break;
        }
      }
    );
  }

  async #runRow(
    action: RowAction,
    id: string
  ): Promise<void> {
    if (isAddComponentAction(action)) {
      await this.#connection.current?.actions.addComponent(
        id,
        addedComponentType(action)
      );

      return;
    }

    switch (action) {
      case "rename":
        this.#view.beginRename(id);
        break;
      case "duplicate":
        this.duplicateSelected();
        break;
      case "delete":
        this.deleteSelected();
        break;
      case "copy":
      case "paste":
        await this.#runClipboard(action);
        break;
      case "lock":
      case "unlock":
        this.#connection.current?.actions.lock(id, action === "lock");
        break;
      case "revert-overrides":
        this.#connection.current?.overrides.revertActor(id);
        break;
      case "apply-to-source":
        this.#connection.current?.overrides.applyToSource(id);
        break;
      case "create-template":
        this.#connection.current?.templates.createFrom(id);
        break;
      case "unpack":
        this.#connection.current?.templates.unpack(id);
        break;
      case "open-template":
      case "select-instances":
      case "share-template":
      case "unshare-template":
        this.#runTemplate(action, id);
        break;
      default:
        await this.#add(action, id);
    }
  }

  async #runClipboard(
    action: ClipboardAction
  ): Promise<void> {
    const clipboard = this.#connection.current?.clipboard;
    if (action === "copy") {
      await clipboard?.copyToSystem();
    }
    else {
      await clipboard?.pasteFromSystem();
    }
  }

  #runTemplate(
    action: TemplateMenuAction,
    id: string
  ): void {
    const editing = this.#connection.current;
    const tree = editing?.document.tree;
    const reference = tree?.template(id) === undefined ? tree?.actor(id)?.template : { id };
    if (editing !== null && reference !== undefined) {
      runTemplateMenuAction(editing.templates, action, reference);
    }
  }

  #anchorMenu(
    editing: SceneEditing,
    row: ActorAnchor,
    inner: boolean
  ): MenuSession {
    function exists(): boolean {
      return editing.overrides.exists(row.ownerId);
    }
    const add = inner ? [] : placeEntries(editing, ACTOR_ADD_ENTRIES);
    const addTo = (
      action: Exclude<AnchorAction, "show-in-asset">
    ): Promise<void> => this.#add(action, row.ownerId, row.anchor);
    const reference = anchorAsset(editing, row);
    const { open } = editing.assetSlots;
    if (reference === null || open === null) {
      return MenuSession.forRow(add, exists, addTo);
    }

    const show: MenuItem<AnchorAction> = {
      id: "show-in-asset",
      label: `Show in ${editing.assetSlots.name(reference)}`,
      icon: "view-frame",
      disabled: editing.live.findAnchor(row.ownerId, row.anchor) === null
    };

    return MenuSession.forRow<AnchorAction>(
      add.length === 0 ? [show] : [...add, "separator", show],
      exists,
      async(action) => {
        if (action === "show-in-asset") {
          open(reference, row.anchor.key);
        }
        else {
          await addTo(action);
        }
      }
    );
  }

  async #add(
    action: PlaceAction,
    parentId: string | null,
    anchor?: SceneAnchorJSON
  ): Promise<void> {
    const editing = this.#connection.current;
    if (editing === null) {
      return;
    }

    const parent = parentId ?? editing.isolation.templateId;
    if (isPlaceTemplateAction(action)) {
      const reference = placedTemplate(editing.libraries, action);
      if (reference !== null) {
        editing.templates.place(reference, parent, anchor);
      }

      return;
    }

    const { actions } = editing;

    const id = await addedNode(actions, action, parent, anchor);
    if (id !== null) {
      this.#view.beginRename(id);
    }
  }
}

function anchorAsset(
  editing: Pick<SceneEditing, "live" | "components">,
  row: ActorAnchor
): AssetReferenceData | null {
  const entry = editing.live.componentEntry(row.anchor.component);
  if (entry === null) {
    return null;
  }

  const slot = editing.components.find(entry.type)?.anchorAsset;

  return slot === undefined ? null : entry.assets?.[slot] ?? null;
}

function addedNode(
  actions: SceneEditing["actions"],
  action: AddAction,
  parentId: string | null,
  anchor: SceneAnchorJSON | undefined
): Promise<string | null> | string | null {
  switch (action) {
    case "add-instance":
      return actions.addInstance(parentId, anchor);
    case "add-folder":
      return actions.addFolder(parentId);
    case "add-actor":
      return actions.addActor(parentId, anchor);
  }
}
