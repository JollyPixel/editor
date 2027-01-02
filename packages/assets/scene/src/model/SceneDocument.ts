// Import Third-party Dependencies
import {
  CommandDocument,
  type CommandChange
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
import { sceneCommandSpec } from "./command/sceneCommands.ts";
import { SceneFootprint } from "./command/SceneFootprint.ts";
import {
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
  SceneBindingJSON,
  SceneCommand,
  SceneComponentJSON,
  SceneComponentOverrideJSON,
  SceneConnectionBodyJSON,
  SceneConnectionJSON,
  SceneEnvironmentJSON,
  SceneNodeJSON,
  SceneRenderHintsJSON,
  SceneSnapshot,
  SceneTemplateReferenceJSON,
  SceneTransformJSON,
  SceneTransformPatch
} from "./types.ts";

type ComponentAssets = Record<string, AssetReferenceJSON | null>;
type ComponentBindings = Record<string, SceneBindingJSON | null>;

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
  template?: SceneTemplateReferenceJSON;
  /**
   * An anchor of a component of the parent.
   */
  anchor?: SceneAnchorJSON;
}

export interface AddTemplateOptions {
  id?: string;
  name: string;
  components?: readonly SceneComponentJSON[];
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
  connections?: SceneConnectionJSON[];
  bindings?: ComponentBindings;
  /**
   * The component to land before; last when omitted.
   */
  beforeId?: string;
}

export type ConnectOptions = SceneConnectionBodyJSON & {
  id?: string;
};

export class SceneDocument extends CommandDocument<
  SceneCommand,
  SceneSnapshot,
  SceneImage
> {
  readonly tree: SceneTreeReader;

  constructor() {
    const tree = new SceneTree();
    super({
      accepts: (command) => tree.accepts(command),
      placeable: (command) => tree.placeable(command),
      apply: (command) => tree.apply(command),
      load: (snapshot) => tree.load(snapshot),
      captureImage: (command) => {
        return {
          footprint: SceneFootprint.capture(tree, command),
          order: [...tree.nodeIds()]
        };
      },
      invert: (command) => sceneCommandSpec(command).invert(tree, command),
      restored: (images) => restoreSceneImages(tree, images)
    });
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
      template,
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
      ...template === undefined ? {} : { template: structuredClone(template) },
      ...anchor === undefined ? {} : { anchor: { ...anchor } }
    }], beforeId);

    return added ? id : null;
  }

  addTemplate(
    options: AddTemplateOptions
  ): string | null {
    const {
      id = randomId(),
      name,
      components = []
    } = options;
    const added = this.addSubtree([{
      kind: "template",
      id,
      name,
      parentId: null,
      visible: true,
      transform: SceneTransform.create(),
      components: [...components]
    }]);

    return added ? id : null;
  }

  changeExported(
    id: string,
    exported: boolean
  ): boolean {
    return this.commit({
      action: "template-exported",
      id,
      exported
    });
  }

  changeRender(
    id: string,
    render: SceneRenderHintsJSON
  ): boolean {
    return this.commit({
      action: "node-render-changed",
      id,
      render
    });
  }

  lock(
    id: string,
    locked: boolean
  ): boolean {
    return this.commit({
      action: "node-lock-changed",
      id,
      locked
    });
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

  changeLayers(
    id: string,
    layers: number
  ): boolean {
    return this.writeActor(id, { layers });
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
    return this.#write(
      id,
      (instanceId, path) => OverrideChange.actor({
        id: instanceId,
        path,
        set: entry
      }),
      () => {
        const {
          name,
          visible,
          layers,
          transform = {}
        } = entry;
        const commands: SceneCommand[] = [];
        if (name !== undefined) {
          commands.push({
            action: "node-renamed",
            id,
            name
          });
        }
        if (visible !== undefined) {
          commands.push({
            action: "node-visibility",
            id,
            visible
          });
        }
        if (layers !== undefined) {
          commands.push({
            action: "actor-layers-changed",
            id,
            layers
          });
        }
        if (Object.keys(transform).length > 0) {
          commands.push({
            action: "actor-transformed",
            id,
            transform
          });
        }

        return commands;
      }
    );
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

    const { data = {}, assets = {}, bindings = {}, connections = {} } = entry;
    const commands: SceneCommand[] = [];
    if (Object.keys(data).length > 0) {
      commands.push(new ComponentChange({ data }).toCommand(id));
    }
    if (Object.keys(assets).length > 0) {
      commands.push({
        action: "component-assets-changed",
        id,
        assets
      });
    }
    if (Object.keys(bindings).length > 0) {
      commands.push({
        action: "component-bindings-changed",
        id,
        bindings
      });
    }
    commands.push(...this.#connectionCommands(id, connections));

    return (commands.length > 0 || Object.keys(connections).length > 0) &&
      this.#commitAll(commands);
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
      connections,
      bindings,
      beforeId
    } = options;
    const added = this.commit({
      action: "component-added",
      actorId,
      component: {
        id,
        type,
        data,
        assets,
        ...connections === undefined ? {} : { connections },
        ...bindings === undefined ? {} : { bindings }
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
    return this.#write(
      id,
      (instanceId, path) => change.toOverride(instanceId, path),
      () => [change.toCommand(id)]
    );
  }

  changeComponentAssets(
    id: string,
    assets: ComponentAssets
  ): boolean {
    return this.writeComponent(id, { assets });
  }

  changeComponentBindings(
    id: string,
    bindings: ComponentBindings
  ): boolean {
    return this.writeComponent(id, { bindings });
  }

  connect(
    componentId: string,
    options: ConnectOptions
  ): string | null {
    const { id = randomId(), ...connection } = options;
    const added = InstancePath.parse(componentId) === null ?
      this.commit({
        action: "connection-added",
        componentId,
        connection: {
          ...connection,
          id
        }
      }) :
      this.writeComponent(componentId, {
        connections: { [id]: connection }
      });

    return added ? id : null;
  }

  reconnect(
    componentId: string,
    id: string,
    connection: SceneConnectionBodyJSON
  ): boolean {
    const inner = InstancePath.parse(componentId);
    if (inner === null) {
      return this.commit({
        action: "connection-changed",
        componentId,
        connection: {
          ...connection,
          id
        }
      });
    }

    return this.writeComponent(componentId, {
      connections: this.#ownsConnection(inner, id) ?
        { [id]: connection } :
        {
          [id]: null,
          [randomId()]: connection
        }
    });
  }

  disconnect(
    componentId: string,
    id: string
  ): boolean {
    const inner = InstancePath.parse(componentId);
    if (inner === null) {
      return this.commit({
        action: "connection-removed",
        componentId,
        id
      });
    }

    return this.override(OverrideChange.component({
      id: inner.instanceId,
      path: inner.path,
      ...this.#ownsConnection(inner, id) ?
        { unset: { connections: [id] } } :
        { set: { connections: { [id]: null } } }
    }));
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

  #ownsConnection(
    { instanceId, path }: InstancePath,
    id: string
  ): boolean {
    const overrides = this.tree.actor(instanceId)?.overrides?.components?.[path];

    return (overrides?.connections?.[id] ?? null) !== null;
  }

  #connectionCommands(
    componentId: string,
    connections: NonNullable<SceneComponentOverrideJSON["connections"]>
  ): SceneCommand[] {
    return Object.entries(connections).flatMap(([id, connection]): SceneCommand[] => {
      const exists = this.tree.connection(componentId, id) !== undefined;
      if (connection === null) {
        return exists ? [
          {
            action: "connection-removed",
            componentId,
            id
          }
        ] : [];
      }

      return [
        {
          action: exists ? "connection-changed" : "connection-added",
          componentId,
          connection: {
            ...connection,
            id
          }
        }
      ];
    });
  }

  #commitAll(
    commands: readonly SceneCommand[]
  ): boolean {
    return commands.every((command) => this.tree.accepts(command)) &&
      commands.map((command) => this.commit(command)).every(Boolean);
  }

  #write(
    id: string,
    override: (instanceId: string, path: string) => OverrideChange,
    commands: () => SceneCommand[]
  ): boolean {
    const inner = InstancePath.parse(id);
    if (inner !== null) {
      return this.override(override(inner.instanceId, inner.path));
    }

    const writes = commands();

    return writes.length > 0 && this.#commitAll(writes);
  }
}
