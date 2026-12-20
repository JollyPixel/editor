// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";
import {
  resolveReparentMoves,
  SubscriptionController,
  type JollyActivateDetail,
  type JollyActivateSwatchDetail,
  type JollyRenameDetail,
  type JollyReparentDetail,
  type JollySelectDetail,
  type JollyToggleExpandDetail,
  type JollyToggleLockDetail,
  type JollyToggleVisibleDetail,
  type MenuBranch,
  type MenuEntry,
  type MenuItem,
  type TreeNode,
  MenuSession
} from "@jolly-pixel/ui";
import type { ShortcutLabels } from "@jolly-pixel/controls";
import type {
  ModelChange,
  ModelDocument,
  VoxelModelCommand
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  duplicateName,
  findHierarchyNode,
  kindLabel,
  ownBlockIds,
  type HierarchyNode,
  type HierarchyNodeKind,
  type ModelHierarchy
} from "../../model/index.ts";
import type { ModelBlocks } from "../../scene/index.ts";
import type {
  BlockSelectionStore,
  PresenceStore,
  TabStore
} from "../../state/index.ts";
import {
  collectExpandableIds,
  toTreeNodes
} from "./hierarchyTreeNodes.ts";
import { HierarchyMaterials } from "./HierarchyMaterials.ts";
import { HierarchyViewMenu } from "./HierarchyViewMenu.ts";
import { MenuActions } from "../../shared/menu/MenuActions.ts";
import type { ModelAction } from "../../keybindings/modelActions.ts";
import {
  DELETE_ITEM,
  DUPLICATE_ITEM,
  RENAME_ITEM
} from "../../shared/menu/menuItems.ts";
import type { ScopeRecorder } from "../history/index.ts";
import type { BlockFraming } from "../view/BlockFraming.ts";
import type {
  NameDialogChoice,
  NameDialogContext,
  NameDialogResult
} from "../../shared/dialogs/NameDialog.ts";
import type {
  HierarchyDuplicateContext,
  HierarchyDuplicateResult
} from "./dialogs/HierarchyDuplicateDialog.ts";
import type {
  DeleteContext,
  DeleteResult
} from "../../shared/dialogs/DeleteDialog.ts";
import { ExpandedRows } from "../../shared/ExpandedRows.ts";
import type { NameFieldOptions } from "../../shared/dialogs/NameDraft.ts";
import type { ModelAccessSignals } from "../../access/ModelAccess.ts";
import {
  BLOCK_SHAPES,
  BLOCK_SHAPE_OPTIONS,
  blockShapeById,
  matchBlockShapeEntry,
  type BlockShapeEntryId
} from "../../shared/blockShapes.ts";

// CONSTANTS
const kAddBlock = {
  id: "add-block",
  label: "Add Block",
  icon: "plus"
};
const kAddFolder = {
  id: "add-folder",
  label: "Add Folder",
  icon: "folder-add"
};
const kShape = {
  id: "shape",
  label: "Shape",
  icon: "block"
};
const kLock = {
  id: "lock",
  label: "Lock",
  icon: "lock"
};
const kUnlock = {
  id: "unlock",
  label: "Unlock",
  icon: "lock"
};
const kCenterPivot = {
  id: "center-pivot",
  label: "Center Pivot",
  icon: "transform-pivot"
};

export interface HierarchyEditing {
  access: ModelAccessSignals;
  document: ModelDocument;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  hierarchy: ModelHierarchy;
  presence: PresenceStore;
  tab: TabStore;
  history: ScopeRecorder<"material">;
  shortcuts: Pick<ShortcutLabels<ModelAction>, "label" | "subscribe">;
  framing: Pick<BlockFraming, "frame">;
}

export interface HierarchyView {
  promptName(
    context: NameDialogContext
  ): Promise<NameDialogResult | null>;
  promptDuplicate(
    context: HierarchyDuplicateContext
  ): Promise<HierarchyDuplicateResult | null>;
  promptDelete(
    context: DeleteContext
  ): Promise<DeleteResult | null>;
  beginRename(
    id: string
  ): void;
  showMaterial(): void;
}

export class HierarchyController {
  #host: ReactiveControllerHost;
  #view: HierarchyView;
  #connection: SubscriptionController<HierarchyEditing>;
  #nodes: TreeNode[] = [];
  #selected: string[] = [];
  #expanded = new ExpandedRows();
  #lastShape: BlockShapeEntryId = "box";
  #materials = new HierarchyMaterials();
  #viewMenu: HierarchyViewMenu;

  #onChange = (
    change: ModelChange
  ): void => {
    const parentId = destinationParent(change.command);
    if (parentId !== null) {
      this.#expanded.expand(parentId);
    }
    this.#rebuild();
  };

  #onReset = (): void => {
    this.#selected = [];
    this.#rebuild();
    this.#expanded.reset(collectExpandableIds(this.#nodes));
  };

  #onSelect = (
    uuid: string | null
  ): void => {
    this.#selected = uuid === null ? [] : [uuid];
    this.#host.requestUpdate();
  };

  constructor(
    host: ReactiveControllerHost,
    view: HierarchyView
  ) {
    this.#host = host;
    this.#view = view;
    this.#viewMenu = new HierarchyViewMenu({
      expanded: this.#expanded,
      nodes: () => this.#nodes,
      requestUpdate: () => host.requestUpdate()
    });
    this.#connection = new SubscriptionController(
      host,
      (editing) => this.#subscribeTo(editing)
    );
  }

  get #editing(): HierarchyEditing | null {
    return this.#connection.current;
  }

  get nodes(): TreeNode[] {
    return this.#nodes;
  }

  get selected(): string[] {
    return this.#selected;
  }

  get expanded(): readonly string[] {
    return this.#expanded.ids;
  }

  get hasSelection(): boolean {
    return this.#selected.length > 0;
  }

  get editable(): boolean {
    return (this.#editing?.tab.active ?? "texture") === "texture";
  }

  get writable(): boolean {
    return this.#editing?.hierarchy.editable ?? false;
  }

  get showsGeometry(): boolean {
    const id = this.#selected[0];

    return this.editable &&
      id !== undefined &&
      this.#editing?.document.tree.nodes.block(id) !== undefined;
  }

  attach(
    editing: HierarchyEditing
  ): void {
    this.#connection.attach(editing);
    this.#onReset();
  }

  readonly handleSelect = (
    event: CustomEvent<JollySelectDetail>
  ): void => {
    this.#selectNodes(event.detail.selected);
  };

  editMaterial(
    id: string
  ): void {
    this.#selectNodes([id]);
    this.#view.showMaterial();
  }

  #selectNodes(
    selected: string[]
  ): void {
    const editing = this.#editing;
    const id = selected[0];
    editing?.selection.select(
      id === undefined ? null : editing.blocks.get(id)?.uuid ?? null
    );
    this.#selected = selected;
    this.#host.requestUpdate();
  }

  readonly handleToggleExpand = (
    event: CustomEvent<JollyToggleExpandDetail>
  ): void => {
    this.#expanded.toggle(event.detail.id, event.detail.expanded);
    this.#host.requestUpdate();
  };

  readonly handleRename = (
    event: CustomEvent<JollyRenameDetail>
  ): void => {
    this.#editing?.hierarchy.rename(
      event.detail.id,
      event.detail.name
    );
  };

  readonly validateRename = (
    detail: JollyRenameDetail
  ): string | null => this.#editing?.hierarchy.renameError(
    detail.id,
    detail.name
  ) ?? null;

  readonly handleToggleVisible = (
    event: CustomEvent<JollyToggleVisibleDetail>
  ): void => {
    const { id, visible } = event.detail;
    const node = this.#hierarchyNode(id);
    if (node === null) {
      return;
    }

    this.#editing?.blocks.changeVisibility(ownBlockIds(node), visible);
  };

  readonly handleToggleLock = (
    event: CustomEvent<JollyToggleLockDetail>
  ): void => {
    this.#editing?.hierarchy.lock(event.detail.id, event.detail.locked);
  };

  readonly handleReparent = (
    event: CustomEvent<JollyReparentDetail>
  ): void => {
    const moves = resolveReparentMoves({
      nodes: this.#nodes,
      ...event.detail
    });
    this.#editing?.hierarchy.moveAll(moves);
  };

  actionTitle(
    title: string,
    action: ModelAction
  ): string {
    return this.#editing?.shortcuts.label(title, action) ?? title;
  }

  readonly addBlock = (): Promise<void> => this.#addBlock(
    this.#selected[0] ?? null
  );

  readonly addFolder = (): Promise<void> => this.#addFolder(
    this.#selected[0] ?? null
  );

  readonly duplicateSelected = async(): Promise<void> => {
    const id = this.#selected[0];
    if (id !== undefined) {
      await this.#duplicate(id);
    }
  };

  readonly deleteSelected = async(): Promise<void> => {
    const id = this.#selected[0];
    if (id !== undefined) {
      await this.#remove(id);
    }
  };

  openMenu(
    id: string | null
  ): MenuSession {
    const editing = this.#editing;
    if (editing === null) {
      return MenuSession.EMPTY;
    }

    const menu = new MenuActions();
    if (id === null) {
      return menu.session(this.#rootEntries(menu, editing));
    }

    const node = this.#hierarchyNode(id);
    if (node === null) {
      return MenuSession.EMPTY;
    }

    return menu.session(
      node.kind === "block" ?
        this.#blockEntries(menu, editing, node) :
        this.#folderEntries(menu, editing, node),
      () => editing.document.tree.nodes.has(id)
    );
  }

  #rootEntries(
    menu: MenuActions,
    editing: HierarchyEditing
  ): MenuEntry<string>[] {
    return [
      this.#writeItem(menu, kAddBlock, () => this.#addBlock(null)),
      this.#writeItem(menu, kAddFolder, () => this.#addFolder(null)),
      "separator",
      this.#viewMenu.showAllEntry(menu, editing),
      ...this.#viewMenu.expansionEntries(menu, null)
    ];
  }

  #blockEntries(
    menu: MenuActions,
    editing: HierarchyEditing,
    node: HierarchyNode
  ): MenuEntry<string>[] {
    const { id } = node;

    return [
      this.#writeItem(
        menu,
        {
          ...kAddBlock,
          label: "Add Child Block"
        },
        () => this.#addBlock(id)
      ),
      this.#writeItem(menu, RENAME_ITEM, () => this.#view.beginRename(id)),
      this.#writeItem(menu, DUPLICATE_ITEM, () => this.#duplicate(id)),
      this.#lockItem(menu, editing, node),
      "separator",
      this.#shapeBranch(menu, editing, id),
      menu.item(
        {
          ...kCenterPivot,
          disabled: !this.editable || !editing.hierarchy.canCenterPivot(id)
        },
        () => editing.hierarchy.centerPivot(id)
      ),
      this.#materials.blockBranch(menu, editing, {
        blockIds: [id],
        reveal: () => this.editMaterial(id)
      }),
      "separator",
      ...this.#viewMenu.focusEntries(menu, editing, node),
      this.#viewMenu.showAllEntry(menu, editing),
      "separator",
      this.#deleteItem(menu, editing, id)
    ];
  }

  #folderEntries(
    menu: MenuActions,
    editing: HierarchyEditing,
    node: HierarchyNode
  ): MenuEntry<string>[] {
    const { id } = node;

    return [
      this.#writeItem(menu, kAddBlock, () => this.#addBlock(id)),
      this.#writeItem(menu, kAddFolder, () => this.#addFolder(id)),
      this.#writeItem(menu, RENAME_ITEM, () => this.#view.beginRename(id)),
      this.#writeItem(menu, DUPLICATE_ITEM, () => this.#duplicate(id)),
      this.#lockItem(menu, editing, node),
      "separator",
      this.#materials.folderBranch(menu, editing, {
        blockIds: [...ownBlockIds(node)],
        reveal: () => this.#view.showMaterial()
      }),
      "separator",
      ...this.#viewMenu.focusEntries(menu, editing, node),
      this.#viewMenu.showAllEntry(menu, editing),
      ...this.#viewMenu.expansionEntries(menu, id),
      "separator",
      this.#deleteItem(menu, editing, id)
    ];
  }

  #lockItem(
    menu: MenuActions,
    editing: HierarchyEditing,
    node: HierarchyNode
  ): MenuItem<string> {
    return menu.item(
      {
        ...node.lock === true ? kUnlock : kLock,
        disabled: !this.editable ||
          !this.writable ||
          node.lock === "inherited"
      },
      () => {
        editing.hierarchy.lock(node.id, node.lock !== true);
      }
    );
  }

  #deleteItem(
    menu: MenuActions,
    editing: HierarchyEditing,
    id: string
  ): MenuItem<string> {
    return menu.item(
      {
        ...DELETE_ITEM,
        disabled: !this.editable ||
          !editing.hierarchy.canRemove(id, { withChildren: false })
      },
      () => this.#remove(id)
    );
  }

  #writeItem(
    menu: MenuActions,
    entry: MenuItem<string>,
    run: () => Promise<void> | void
  ): MenuItem<string> {
    return menu.item(
      {
        ...entry,
        disabled: !this.editable || !this.writable
      },
      run
    );
  }

  #shapeBranch(
    menu: MenuActions,
    editing: HierarchyEditing,
    id: string
  ): MenuBranch<string> {
    const reshapable = this.editable && editing.hierarchy.canTransform(id);
    const current = this.#currentShape(id);

    return menu.branch(kShape, BLOCK_SHAPES.map((entry) => menu.item(
      {
        id: entry.id,
        label: entry.label,
        icon: entry.icon,
        disabled: !reshapable || entry.id === current
      },
      () => editing.hierarchy.reshape(id, entry.shape)
    )));
  }

  #currentShape(
    id: string
  ): BlockShapeEntryId | null {
    const block = this.#editing?.document.tree.nodes.block(id);

    return block === undefined ?
      null :
      matchBlockShapeEntry(block.shape).id;
  }

  async #addBlock(
    parentId: string | null
  ): Promise<void> {
    const result = await this.#promptNew("block", parentId, {
      label: "Shape",
      options: BLOCK_SHAPE_OPTIONS,
      value: this.#lastShape
    });
    if (result === null) {
      return;
    }

    const { id, shape } = blockShapeById(result.choice);
    this.#lastShape = id;
    const uuid = this.#editing?.hierarchy.createBlock(result.name, parentId, shape) ?? null;
    if (uuid !== null) {
      this.#selectNodes([uuid]);
    }
  }

  async #addFolder(
    parentId: string | null
  ): Promise<void> {
    const result = await this.#promptNew("folder", parentId);
    if (result !== null) {
      this.#editing?.hierarchy.createFolder(result.name, parentId);
    }
  }

  #promptNew(
    kind: HierarchyNodeKind,
    parentId: string | null,
    choice?: NameDialogChoice
  ): Promise<NameDialogResult | null> {
    const label = kindLabel(kind);

    return this.#view.promptName({
      heading: `New ${label}`,
      fieldLabel: `${label} name`,
      ...this.#naming(kind, label, parentId),
      ...choice === undefined ? {} : { choice }
    });
  }

  #naming(
    kind: HierarchyNodeKind,
    name: string,
    parentId: string | null
  ): NameFieldOptions {
    const editing = this.#editing;
    if (kind === "folder" || editing === null) {
      return { defaultName: name };
    }

    return {
      defaultName: editing.document.tree.nodes.blockNamesUnder(parentId).free(name),
      validate: (candidate) => editing.hierarchy.blockNameError(candidate, parentId)
    };
  }

  async #duplicate(
    id: string
  ): Promise<void> {
    const source = this.#hierarchyNode(id);
    if (source === null) {
      return;
    }

    const hasChildren = source.children.length > 0;
    const parentId = this.#editing?.document.tree.nodes.get(id)?.parentId ?? null;
    const result = await this.#view.promptDuplicate({
      hasChildren,
      ...this.#naming(source.kind, duplicateName(source.name), parentId)
    });
    const editing = this.#editing;
    if (result === null || editing === null) {
      return;
    }

    const duplicateId = editing.hierarchy.duplicate(source.id, result);
    if (duplicateId === null) {
      return;
    }

    if (result.includeChildren && hasChildren) {
      this.#expanded.expand(duplicateId);
    }
    this.#selectNodes([duplicateId]);
  }

  async #remove(
    id: string
  ): Promise<void> {
    const source = this.#hierarchyNode(id);
    if (source === null) {
      return;
    }

    const result = await this.#view.promptDelete({
      heading: source.kind === "folder"
        ? "Delete Folder"
        : "Delete Block",
      hasChildren: source.children.length > 0 &&
        this.#editing?.hierarchy.canRemove(id, { withChildren: true }) === true
    });
    const editing = this.#editing;
    if (result === null || editing === null) {
      return;
    }

    const removed = editing.hierarchy.remove(
      source.id,
      { withChildren: result.deleteChildren }
    );
    if (removed) {
      this.#selectNodes([]);
    }
  }

  readonly handleActivate = (
    event: CustomEvent<JollyActivateDetail>
  ): void => {
    const { id } = event.detail;
    if (this.#editing?.document.tree.nodes.get(id)?.kind === "folder") {
      this.#expanded.toggle(id);
      this.#host.requestUpdate();
    }
  };

  readonly handleActivateSwatch = (
    event: CustomEvent<JollyActivateSwatchDetail>
  ): void => {
    this.editMaterial(event.detail.id);
  };

  #hierarchyNode(
    id: string
  ): HierarchyNode | null {
    if (this.#editing === null) {
      return null;
    }

    return findHierarchyNode(
      this.#editing.hierarchy.nodes(),
      id
    );
  }

  #subscribeTo(
    editing: HierarchyEditing
  ): Array<() => void> {
    const {
      access,
      document,
      blocks,
      selection,
      presence,
      tab,
      shortcuts
    } = editing;

    return [
      access.subscribe("change", () => this.#host.requestUpdate()),
      document.subscribe("change", this.#onChange),
      document.subscribe("reset", this.#onReset),
      blocks.subscribe("blockVisibilityChanged", this.#rebuild),
      selection.subscribe("select", this.#onSelect),
      presence.subscribe("blockSelectionsChange", this.#rebuild),
      tab.subscribe("change", () => this.#host.requestUpdate()),
      shortcuts.subscribe(() => this.#host.requestUpdate())
    ];
  }

  readonly #rebuild = (): void => {
    const editing = this.#editing;
    if (editing !== null) {
      this.#nodes = toTreeNodes(
        editing.hierarchy.nodes(),
        editing.presence.blockSelections,
        (id) => editing.blocks.get(id)?.visible ?? true
      );
    }
    this.#host.requestUpdate();
  };
}

function destinationParent(
  command: VoxelModelCommand
): string | null {
  switch (command.action) {
    case "node-added":
      return command.node.parentId;
    case "node-moved":
      return command.parentId;
    default:
      return null;
  }
}
