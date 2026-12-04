// Import Third-party Dependencies
import {
  CommandDocument,
  type CommandChange,
  type CommandState
} from "@jolly-pixel/history";
import {
  randomId,
  withBefore
} from "@jolly-pixel/asset.common";
import { InstancePath } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ComponentChange } from "./changes/ComponentChange.ts";
import {
  OverrideChange,
  type OverrideEntry
} from "./changes/OverrideChange.ts";
import { SceneTree, type SceneTreeReader } from "./tree/SceneTree.ts";
import { SceneTransform } from "./SceneTransform.ts";
import { invertSceneCommand } from "./command/sceneCommands.ts";
import {
  captureSceneImage,
  restoreSceneImages,
  type SceneImage
} from "./history/sceneImages.ts";
import type {
  AssetReferenceJSON,
  JSONObject,
  SceneActorOverrideJSON,
  SceneActorPlacement,
  SceneActorTransformJSON,
  SceneAnchorJSON,
  SceneCommand,
  SceneComponentJSON,
  SceneComponentOverrideJSON,
  SceneEnvironmentJSON,
  SceneNodeJSON,
  SceneSnapshot,
  SceneTransformJSON,
  SceneTransformPatch
} from "./types.ts";

type ComponentAssets = Record<string, AssetReferenceJSON | null>;

export type { SceneImage };

export type SceneChange = CommandChange<SceneCommand, SceneImage>;

export interface AddActorOptions {
  id?: string;
  name: string;
  parentId?: string | null;
  /**
   * The sibling to land before; last when omitted.
   */
  beforeId?: string;
  visible?: boolean;
  transform?: Partial<SceneTransformJSON>;
  components?: readonly SceneComponentJSON[];
  prefab?: AssetReferenceJSON;
  /**
   * An anchor of a component of the parent.
   */
  anchor?: SceneAnchorJSON;
}

export interface AddFolderOptions {
  id?: string;
  name: string;
  parentId?: string | null;
  /**
   * The sibling to land before; last when omitted.
   */
  beforeId?: string;
}

export interface MoveActorOptions {
  /**
   * The transform relative to the new parent, or to its anchor.
   */
  transform: SceneTransformJSON;
  /**
   * The sibling to land before; last when omitted.
   */
  beforeId?: string;
}

export interface MoveFolderOptions {
  /**
   * The sibling to land before; last when omitted.
   */
  beforeId?: string;
  /**
   * New transforms of the actors the folder holds, relative to their new
   * parent actor.
   */
  transforms?: readonly SceneActorTransformJSON[];
}

export interface AddComponentOptions {
  id?: string;
  type: string;
  data?: JSONObject;
  assets?: ComponentAssets;
  /**
   * The component to land before; last when omitted.
   */
  beforeId?: string;
}

export interface ConnectOptions {
  id?: string;
  /**
   * Field of the source component holding the signal.
   */
  signal: string;
  /**
   * Id of the component whose method receives the signal.
   */
  target: string;
  method: string;
  /**
   * @default false
   */
  once?: boolean;
}

export class SceneDocument extends CommandDocument<
  SceneCommand,
  SceneSnapshot,
  SceneImage
> {
  readonly tree: SceneTreeReader;

  constructor() {
    const tree = new SceneTree();
    super(sceneState(tree));
    this.tree = tree;
  }

  addActor(
    options: AddActorOptions
  ): string | null {
    const {
      id = randomId(),
      name,
      parentId = null,
      beforeId,
      visible = true,
      transform,
      components = [],
      prefab,
      anchor
    } = options;
    const added = this.addSubtree([{
      id,
      name,
      parentId,
      visible,
      transform: SceneTransform.create(transform),
      components: [...components],
      ...prefab === undefined ? {} : { prefab: { ...prefab } },
      ...anchor === undefined ? {} : { anchor: { ...anchor } }
    }], beforeId);

    return added ? id : null;
  }

  addFolder(
    options: AddFolderOptions
  ): string | null {
    const {
      id = randomId(),
      name,
      parentId = null,
      beforeId
    } = options;
    const added = this.addSubtree([{
      kind: "folder",
      id,
      name,
      parentId,
      visible: true
    }], beforeId);

    return added ? id : null;
  }

  addSubtree(
    nodes: readonly SceneNodeJSON[],
    beforeId?: string
  ): boolean {
    return this.commit({
      action: "node-added",
      nodes: [...nodes],
      ...withBefore(beforeId)
    });
  }

  remove(
    id: string
  ): boolean {
    return this.commit({
      action: "node-removed",
      id
    });
  }

  rename(
    id: string,
    name: string
  ): boolean {
    return this.writeActor(id, { name });
  }

  changeVisibility(
    id: string,
    visible: boolean
  ): boolean {
    return this.writeActor(id, { visible });
  }

  move(
    id: string,
    placement: SceneActorPlacement,
    options: MoveActorOptions
  ): boolean {
    const { parentId, anchor } = placement;

    return this.commit({
      action: "node-moved",
      id,
      parentId,
      transform: options.transform,
      ...anchor === undefined ? {} : { anchor: { ...anchor } },
      ...withBefore(options.beforeId)
    });
  }

  moveFolder(
    id: string,
    parentId: string | null,
    options: MoveFolderOptions = {}
  ): boolean {
    const { beforeId, transforms = [] } = options;

    return this.commit({
      action: "node-moved",
      id,
      parentId,
      ...transforms.length === 0 ? {} : { transforms: structuredClone([...transforms]) },
      ...withBefore(beforeId)
    });
  }

  transform(
    id: string,
    transform: SceneTransformPatch
  ): boolean {
    return this.writeActor(id, { transform });
  }

  writeActor(
    id: string,
    entry: SceneActorOverrideJSON
  ): boolean {
    const inner = InstancePath.parse(id);
    if (inner !== null) {
      return this.override(OverrideChange.actor({
        id: inner.instanceId,
        path: inner.path,
        set: entry
      }));
    }

    const { name, visible, transform = {} } = entry;

    return allCommitted([
      name === undefined ? null : this.commit({
        action: "node-renamed",
        id,
        name
      }),
      visible === undefined ? null : this.commit({
        action: "node-visibility",
        id,
        visible
      }),
      Object.keys(transform).length === 0 ? null : this.commit({
        action: "actor-transformed",
        id,
        transform
      })
    ]);
  }

  writeComponent(
    id: string,
    entry: SceneComponentOverrideJSON
  ): boolean {
    const inner = InstancePath.parse(id);
    if (inner !== null) {
      return this.override(OverrideChange.component({
        id: inner.instanceId,
        path: inner.path,
        set: entry
      }));
    }

    const { data = {}, assets = {} } = entry;

    return allCommitted([
      Object.keys(data).length === 0 ?
        null :
        this.commit(new ComponentChange({ data }).toCommand(id)),
      Object.keys(assets).length === 0 ? null : this.commit({
        action: "component-assets-changed",
        id,
        assets
      })
    ]);
  }

  applyOverrideEntry(
    override: OverrideEntry
  ): boolean {
    return override.group === "actors" ?
      this.writeActor(override.path, override.entry) :
      this.writeComponent(override.path, override.entry);
  }

  addComponent(
    actorId: string,
    options: AddComponentOptions
  ): string | null {
    const {
      id = randomId(),
      type,
      data = {},
      assets = {},
      beforeId
    } = options;
    const added = this.commit({
      action: "component-added",
      actorId,
      component: {
        id,
        type,
        data,
        assets
      },
      ...withBefore(beforeId)
    });

    return added ? id : null;
  }

  removeComponent(
    id: string
  ): boolean {
    const actorId = this.tree.componentOwner(id);

    return actorId !== undefined && this.commit({
      action: "component-removed",
      actorId,
      id
    });
  }

  moveComponent(
    id: string,
    beforeId?: string
  ): boolean {
    const actorId = this.tree.componentOwner(id);

    return actorId !== undefined && this.commit({
      action: "component-moved",
      actorId,
      id,
      ...withBefore(beforeId)
    });
  }

  changeComponent(
    id: string,
    change: ComponentChange
  ): boolean {
    const inner = InstancePath.parse(id);

    return inner === null ?
      this.commit(change.toCommand(id)) :
      this.override(change.toOverride(inner.instanceId, inner.path));
  }

  changeComponentAssets(
    id: string,
    assets: ComponentAssets
  ): boolean {
    return this.writeComponent(id, { assets });
  }

  connect(
    componentId: string,
    options: ConnectOptions
  ): string | null {
    const {
      id = randomId(),
      signal,
      target,
      method,
      once = false
    } = options;
    const added = this.commit({
      action: "connection-added",
      componentId,
      connection: {
        id,
        signal,
        target,
        method,
        ...once ? { once } : {}
      }
    });

    return added ? id : null;
  }

  disconnect(
    componentId: string,
    id: string
  ): boolean {
    return this.commit({
      action: "connection-removed",
      componentId,
      id
    });
  }

  override(
    change: OverrideChange
  ): boolean {
    return this.commit(change.toCommand());
  }

  changeEnvironment(
    environment: SceneEnvironmentJSON
  ): boolean {
    return this.commit({
      action: "environment-changed",
      environment
    });
  }
}

function allCommitted(
  commits: readonly (boolean | null)[]
): boolean {
  const made = commits.filter((committed) => committed !== null);

  return made.length > 0 && made.every(Boolean);
}

function sceneState(
  tree: SceneTree
): CommandState<SceneCommand, SceneSnapshot, SceneImage> {
  return {
    accepts: (command) => tree.accepts(command),
    placeable: (command) => tree.placeable(command),
    apply: (command) => tree.apply(command),
    load: (snapshot) => tree.load(snapshot),
    captureImage: (command) => captureSceneImage(tree, command),
    invert: (command) => invertSceneCommand(tree, command),
    restored: (images) => restoreSceneImages(tree, images)
  };
}
