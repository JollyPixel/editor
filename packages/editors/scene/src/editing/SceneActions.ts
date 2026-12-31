// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  ownedCopy,
  type AddActorOptions,
  type ConnectOptions,
  type SceneActorPlacement,
  type SceneAnchorJSON,
  type SceneBindingJSON,
  type SceneComponentJSON,
  type SceneConnectionBodyJSON,
  type SceneDocument,
  type SceneEnvironmentJSON,
  type SceneRenderHintsJSON
} from "@jolly-pixel/asset.scene/client";
import { fitContent } from "@jolly-pixel/asset.scene/contract";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";
import type {
  AssetChange,
  SceneComponents
} from "../components/SceneComponents.ts";
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistory
} from "../features/history/sceneHistory.ts";
import type { EditAssets } from "../scene/EditAssets.ts";
import { rebaseTransform } from "../scene/sceneTransform.ts";
import type {
  ComponentFocus,
  SelectionStore
} from "../state/SelectionStore.ts";
import { ActorWrites } from "./ActorWrites.ts";
import type {
  SceneAssetSlots,
  SceneLiveView
} from "./SceneEditing.ts";

// CONSTANTS
const kActorName = "Actor";
const kFolderName = "Folder";

type PickedAssets = Record<string, AssetReferenceData>;
type ActionComponents = Pick<
  SceneComponents,
  "requiredAssetSlots" | "find" | "checkedAssets" | "automaticData"
>;

export interface ActorMove extends SceneActorPlacement {
  id: string;
  beforeId?: string;
}

export interface SceneActionsOptions {
  document: SceneDocument;
  history: Pick<SceneHistory, "record" | "undo" | "redo">;
  selection: SelectionStore;
  components: ActionComponents;
  assetSlots: Pick<SceneAssetSlots, "name" | "pick" | "pickScene">;
  assets: Pick<EditAssets, "resolve" | "ready">;
  live: Pick<SceneLiveView, "findAnchor" | "contentBounds" | "componentEntry">;
  access: Pick<SceneAccess, "can" | "readOnly">;
}

export class SceneActions {
  #document: SceneDocument;
  #access: Pick<SceneAccess, "can" | "readOnly">;
  #history: Pick<SceneHistory, "record" | "undo" | "redo">;
  #selection: SelectionStore;
  #components: ActionComponents;
  #assetSlots: Pick<SceneAssetSlots, "name" | "pick" | "pickScene">;
  #assets: Pick<EditAssets, "resolve" | "ready">;
  #live: Pick<SceneLiveView, "findAnchor" | "contentBounds" | "componentEntry">;
  #writes: ActorWrites;

  constructor(
    options: SceneActionsOptions
  ) {
    this.#document = options.document;
    this.#history = options.history;
    this.#selection = options.selection;
    this.#components = options.components;
    this.#assetSlots = options.assetSlots;
    this.#assets = options.assets;
    this.#live = options.live;
    this.#access = options.access;
    this.#writes = new ActorWrites(options.document, options.access);
  }

  undo(): boolean {
    return !this.#access.readOnly && this.#history.undo(SCENE_HISTORY_SCOPE);
  }

  redo(): boolean {
    return !this.#access.readOnly && this.#history.redo(SCENE_HISTORY_SCOPE);
  }

  addActor(
    parentId: string | null,
    anchor?: SceneAnchorJSON
  ): string | null {
    return this.#add({
      name: kActorName,
      parentId,
      anchor
    });
  }

  addFolder(
    parentId: string | null
  ): string | null {
    if (!this.#access.can("hierarchy")) {
      return null;
    }

    const placed = parentId !== null && this.#document.tree.canContain(parentId);
    const id = this.#document.addFolder({
      name: kFolderName,
      parentId: placed ? parentId : null
    });
    if (id !== null) {
      this.#selection.select([id]);
    }

    return id;
  }

  async addInstance(
    parentId: string | null,
    anchor?: SceneAnchorJSON
  ): Promise<string | null> {
    if (!this.#access.can("hierarchy")) {
      return null;
    }

    const prefab = await this.#assetSlots.pickScene();
    if (prefab === null) {
      return null;
    }

    return this.#add({
      name: this.#assetSlots.name(prefab),
      parentId,
      anchor,
      prefab
    });
  }

  async addComponent(
    actorId: string,
    type: string
  ): Promise<string | null> {
    if (!this.#access.can("components")) {
      return null;
    }

    const assets = await this.#pickAssets(type);
    if (assets === null) {
      return null;
    }

    await this.#assets.ready(this.#components.checkedAssets(type, assets));
    if (
      !this.#access.can("components") ||
      !this.#document.tree.has(actorId)
    ) {
      return null;
    }

    const data = fitContent(
      this.#components.find(type)?.initialData ?? {},
      this.#live.contentBounds(actorId)
    );
    const id = this.#document.addComponent(actorId, {
      type,
      data: {
        ...data,
        ...this.#components.automaticData({ type, data, assets }, this.#assets)
      },
      assets
    });
    if (id !== null) {
      this.#selection.focus({
        ownerId: actorId,
        componentId: id
      });
    }

    return id;
  }

  canEditSelection(): boolean {
    const { primary, focused } = this.#selection;

    return primary !== null && this.#canEditFocus() && (
      focused === null ||
      this.#document.tree.component(focused.componentId) !== undefined
    );
  }

  duplicateSelection(): string[] {
    if (!this.#canEditFocus()) {
      return [];
    }

    const { focused } = this.#selection;
    if (focused !== null) {
      return this.#duplicateComponent(focused);
    }

    const { tree } = this.#document;
    const roots = tree.topmostIds(this.#selection.ids);
    const copies = this.#history.record(
      SCENE_HISTORY_SCOPE,
      "Duplicate",
      () => roots.flatMap((id) => {
        const copy = tree.copySubtree(id);
        const added = this.#document.addSubtree(
          copy,
          tree.findNextSibling(id)
        );

        return added ? [copy[0].id] : [];
      })
    );
    if (copies.length > 0) {
      this.#selection.select(copies);
    }

    return copies;
  }

  removeSelection(): void {
    if (!this.#canEditFocus()) {
      return;
    }

    const { focused } = this.#selection;
    if (focused !== null) {
      this.#document.removeComponent(focused.componentId);

      return;
    }

    const roots = this.#document.tree.topmostIds(this.#selection.ids);
    if (roots.length === 0) {
      return;
    }

    this.#history.record(SCENE_HISTORY_SCOPE, "Delete", () => {
      for (const id of roots) {
        this.#document.remove(id);
      }
    });
  }

  move(
    moves: readonly ActorMove[]
  ): void {
    const { tree } = this.#document;
    const movable = moves.filter(({ id }) => !tree.isLocked(id));
    if (!this.#access.can("hierarchy") || movable.length === 0) {
      return;
    }

    this.#history.record(SCENE_HISTORY_SCOPE, "Move", () => {
      for (const { id, beforeId, ...placement } of movable) {
        if (tree.folder(id) === undefined) {
          this.#document.move(id, placement, {
            transform: rebaseTransform(tree, this.#live, id, placement),
            ...beforeId === undefined ? {} : { beforeId }
          });
        }
        else {
          this.#moveFolder(id, placement.parentId, beforeId);
        }
      }
    });
  }

  rename(
    id: string,
    name: string
  ): boolean {
    return this.#writes.rename(id, name);
  }

  changeVisibility(
    id: string,
    visible: boolean
  ): boolean {
    return this.#writes.changeVisibility(id, visible);
  }

  changeLayers(
    id: string,
    layers: number
  ): boolean {
    return this.#writes.changeLayers(id, layers);
  }

  lock(
    id: string,
    locked: boolean
  ): boolean {
    return this.#access.can("hierarchy", id) &&
      this.#document.tree.holdsLock(id) !== locked &&
      this.#document.lock(id, locked);
  }

  async changeComponentAssets(
    id: string,
    assets: AssetChange
  ): Promise<boolean> {
    const replaced = this.#live.componentEntry(id);
    const checked = replaced === null ?
      [] :
      this.#components.checkedAssets(replaced.type, assets);
    if (replaced === null || checked.length === 0) {
      return this.#writes.writeComponent(id, { assets });
    }

    await this.#assets.ready(checked);
    const current = this.#live.componentEntry(id);
    if (
      current === null ||
      Object.keys(assets).some((slot) => current.assets[slot]?.id !== replaced.assets[slot]?.id)
    ) {
      return false;
    }

    const data = this.#components.automaticData({
      ...current,
      assets: {
        ...current.assets,
        ...assets
      }
    }, this.#assets);

    return this.#history.record(
      SCENE_HISTORY_SCOPE,
      "Change component asset",
      () => this.#writes.writeComponent(id, { data, assets })
    );
  }

  changeComponentBindings(
    id: string,
    bindings: Record<string, SceneBindingJSON | null>
  ): boolean {
    return this.#writes.changeComponentBindings(id, bindings);
  }

  changeRender(
    id: string,
    render: SceneRenderHintsJSON
  ): boolean {
    return this.#writes.changeRender(id, render);
  }

  removeComponent(
    id: string
  ): boolean {
    return this.#access.can("components", id) && this.#document.removeComponent(id);
  }

  moveComponent(
    id: string,
    beforeId?: string
  ): boolean {
    return this.#access.can("components", id) && this.#document.moveComponent(id, beforeId);
  }

  connect(
    componentId: string,
    connection: ConnectOptions
  ): string | null {
    return this.#access.can("signals", componentId) ?
      this.#document.connect(componentId, connection) :
      null;
  }

  reconnect(
    componentId: string,
    id: string,
    connection: SceneConnectionBodyJSON
  ): boolean {
    return this.#access.can("signals", componentId) && this.#history.record(
      SCENE_HISTORY_SCOPE,
      "Edit connection",
      () => this.#document.reconnect(componentId, id, connection)
    );
  }

  disconnect(
    componentId: string,
    id: string
  ): boolean {
    return this.#access.can("signals", componentId) && this.#document.disconnect(componentId, id);
  }

  changeEnvironment(
    environment: SceneEnvironmentJSON
  ): boolean {
    return this.#access.can("environment") &&
      this.#document.changeEnvironment(environment);
  }

  #canEditFocus(): boolean {
    return this.#access.can(this.#selection.focused === null ? "hierarchy" : "components");
  }

  #add(
    options: AddActorOptions & { parentId: string | null; }
  ): string | null {
    if (!this.#access.can("hierarchy")) {
      return null;
    }

    const { parentId, anchor, ...rest } = options;
    const placed = parentId !== null && this.#document.tree.has(parentId);
    const id = this.#document.addActor({
      ...rest,
      parentId: placed ? parentId : null,
      ...placed && anchor !== undefined ? { anchor } : {}
    });
    if (id !== null) {
      this.#selection.select([id]);
    }

    return id;
  }

  #moveFolder(
    id: string,
    parentId: string | null,
    beforeId: string | undefined
  ): void {
    const { tree } = this.#document;
    const keepsActorParent = tree.actorParentId(id) === tree.nearestActor(parentId);
    const transforms = keepsActorParent ? [] : Array.from(tree.childActors(id), (actor) => {
      return {
        id: actor.id,
        transform: rebaseTransform(tree, this.#live, actor.id, { parentId })
      };
    });

    this.#document.moveFolder(id, parentId, {
      ...beforeId === undefined ? {} : { beforeId },
      transforms
    });
  }

  #duplicateComponent(
    { ownerId, componentId }: ComponentFocus
  ): string[] {
    const components = this.#document.tree.actor(ownerId)?.components ?? [];
    const index = components.findIndex(({ id }) => id === componentId);
    const source = components[index];
    if (source === undefined) {
      return [];
    }

    const { type, data, assets, bindings } = ownedCopy<SceneComponentJSON>(source);
    const copyId = this.#document.addComponent(ownerId, {
      type,
      data,
      assets,
      bindings,
      beforeId: components[index + 1]?.id
    });
    if (copyId === null) {
      return [];
    }
    this.#selection.focus({
      ownerId,
      componentId: copyId
    });

    return [copyId];
  }

  async #pickAssets(
    type: string
  ): Promise<PickedAssets | null> {
    const assets: PickedAssets = {};
    for (const [slot, assetType] of Object.entries(this.#components.requiredAssetSlots(type))) {
      const picked = await this.#assetSlots.pick(assetType, null);
      if (picked === null) {
        return null;
      }
      assets[slot] = picked;
    }

    return assets;
  }
}
