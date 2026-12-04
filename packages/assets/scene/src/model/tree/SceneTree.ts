// Import Third-party Dependencies
import {
  findNextId,
  insertedBefore,
  OrderedTree
} from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type {
  AssetReferenceJSON,
  SceneActorJSON,
  SceneActorView,
  SceneCommand,
  SceneComponentView,
  SceneConnectionView,
  SceneEnvironmentView,
  SceneFolderView,
  SceneNodeJSON,
  SceneNodeView,
  SceneSnapshot
} from "../../network/types.ts";
import { ComponentChange } from "../changes/ComponentChange.ts";
import { ComponentOwners } from "./ComponentOwners.ts";
import {
  OverrideChange,
  type OverrideCommand
} from "../changes/OverrideChange.ts";
import { ownedCopy } from "../ownedCopy.ts";
import { SceneTransform } from "../changes/SceneTransform.ts";
import {
  actorReferences,
  rebindActor
} from "./sceneReferences.ts";
import {
  isPrefabInstance,
  isSceneActor,
  isSceneFolder
} from "./sceneNodes.ts";
import { copySubtree } from "./subtreeCopy.ts";
import {
  findNodeListProblem,
  fitsDataLimit,
  isPlainId
} from "./nodeListProblems.ts";

export { COMPONENT_DATA_MAX_LENGTH } from "./nodeListProblems.ts";

export type SceneTreeReader = Pick<
  SceneTree,
  | "size"
  | "environment"
  | "has"
  | "canContain"
  | "canHoldComponents"
  | "node"
  | "nodes"
  | "nodeIds"
  | "actor"
  | "actors"
  | "folder"
  | "actorParentId"
  | "childActors"
  | "hiddenByFolder"
  | "gameActor"
  | "gameActors"
  | "ancestorIds"
  | "findNextSibling"
  | "subtree"
  | "copySubtree"
  | "topmostIds"
  | "component"
  | "componentOwner"
  | "findNextComponent"
  | "connection"
  | "findNextConnection"
  | "toJSON"
>;

type NodeMovedCommand = Extract<SceneCommand, { action: "node-moved"; }>;

export interface SceneTreeOptions {
  sceneId?: string;
}

export class SceneTree {
  #nodes = new OrderedTree<SceneNodeView>({
    entry: "node",
    canContain: (node) => isSceneFolder(node) || !isPrefabInstance(node)
  });
  #owners = new ComponentOwners();
  #environment: SceneEnvironmentView = null;
  #sceneId: string | null;

  constructor(
    options: SceneTreeOptions = {}
  ) {
    this.#sceneId = options.sceneId ?? null;
  }

  get size(): number {
    return this.#nodes.size;
  }

  get environment(): SceneEnvironmentView {
    return this.#environment;
  }

  has(
    id: string
  ): boolean {
    return this.#nodes.has(id);
  }

  canContain(
    id: string | null
  ): boolean {
    return this.#nodes.isParent(id);
  }

  canHoldComponents(
    id: string
  ): boolean {
    const actor = this.actor(id);

    return actor !== undefined && !isPrefabInstance(actor);
  }

  node(
    id: string
  ): SceneNodeView | undefined {
    return this.#nodes.peek(id);
  }

  nodes(): IterableIterator<SceneNodeView> {
    return this.#nodes.scan();
  }

  * nodeIds(): IterableIterator<string> {
    for (const node of this.#nodes.scan()) {
      yield node.id;
    }
  }

  actor(
    id: string
  ): SceneActorView | undefined {
    const node = this.#nodes.peek(id);

    return node !== undefined && isSceneActor(node) ? node : undefined;
  }

  * actors(): IterableIterator<SceneActorView> {
    for (const node of this.#nodes.scan()) {
      if (isSceneActor(node)) {
        yield node;
      }
    }
  }

  folder(
    id: string
  ): SceneFolderView | undefined {
    const node = this.#nodes.peek(id);

    return node !== undefined && isSceneFolder(node) ? node : undefined;
  }

  actorParentId(
    id: string
  ): string | null {
    for (const ancestorId of this.#nodes.ancestorIds(id)) {
      if (this.actor(ancestorId) !== undefined) {
        return ancestorId;
      }
    }

    return null;
  }

  * childActors(
    id: string | null
  ): IterableIterator<SceneActorView> {
    for (const child of this.#nodes.peekChildren(id)) {
      if (isSceneFolder(child)) {
        yield* this.childActors(child.id);
      }
      else {
        yield child;
      }
    }
  }

  hiddenByFolder(
    id: string
  ): boolean {
    for (const ancestorId of this.#nodes.ancestorIds(id)) {
      if (this.folder(ancestorId)?.visible === false) {
        return true;
      }
    }

    return false;
  }

  gameActor(
    id: string
  ): SceneActorJSON | undefined {
    const actor = this.actor(id);

    return actor === undefined ? undefined : this.#gameActor(actor);
  }

  gameActors(): SceneActorJSON[] {
    return Array.from(this.actors(), (actor) => this.#gameActor(actor));
  }

  ancestorIds(
    id: string
  ): IterableIterator<string> {
    return this.#nodes.ancestorIds(id);
  }

  findNextSibling(
    id: string
  ): string | undefined {
    return this.#nodes.findNextSibling(id);
  }

  subtree(
    id: string
  ): SceneNodeView[] {
    return this.#nodes.peekSubtree(id);
  }

  copySubtree(
    id: string
  ): SceneNodeJSON[] {
    const source = this.#nodes.peekSubtree(id);
    const [root] = source;
    if (root === undefined) {
      return [];
    }
    const siblingNames = new Set(
      this.#nodes.peekChildren(root.parentId).map(({ name }) => name)
    );

    return copySubtree(source, siblingNames);
  }

  topmostIds(
    ids: Iterable<string>
  ): string[] {
    const wanted = new Set(ids);

    return [...this.nodeIds()]
      .filter((id) => wanted.has(id) &&
        ![...this.#nodes.ancestorIds(id)].some((parentId) => wanted.has(parentId)));
  }

  component(
    id: string
  ): SceneComponentView | undefined {
    return this.#peekOwner(id)?.components.find(
      (component) => component.id === id
    );
  }

  componentOwner(
    id: string
  ): string | undefined {
    return this.#owners.owner(id);
  }

  findNextComponent(
    id: string
  ): string | undefined {
    const owner = this.#peekOwner(id);
    if (owner === undefined) {
      return undefined;
    }

    return findNextId(owner.components.map((component) => component.id), id);
  }

  connection(
    componentId: string,
    id: string
  ): SceneConnectionView | undefined {
    return this.component(componentId)?.connections?.find(
      (connection) => connection.id === id
    );
  }

  findNextConnection(
    componentId: string,
    id: string
  ): string | undefined {
    const connections = this.component(componentId)?.connections ?? [];

    return findNextId(connections.map((connection) => connection.id), id);
  }

  references(): AssetReferenceJSON[] {
    const references = new Map<string, AssetReferenceJSON>();
    if (this.#environment !== null) {
      const { id, kind } = this.#environment;
      references.set(`${kind}:${id}`, {
        id,
        kind
      });
    }
    for (const actor of this.actors()) {
      for (const { id, kind } of actorReferences(actor)) {
        references.set(`${kind}:${id}`, {
          id,
          kind
        });
      }
    }

    return [...references.values()];
  }

  rebind(
    idMap: ReadonlyMap<string, string>
  ): void {
    for (const actor of [...this.actors()]) {
      this.#updateActor(actor.id, (current) => rebindActor(current, idMap));
    }
    if (this.#environment !== null) {
      this.#environment = {
        ...this.#environment,
        id: idMap.get(this.#environment.id) ?? this.#environment.id
      };
    }
  }

  placeable(
    command: SceneCommand
  ): SceneCommand {
    if (!("beforeId" in command) || this.#hasSlot(command)) {
      return command;
    }

    const { beforeId: _beforeId, ...placed } = command;

    return placed;
  }

  accepts(
    command: SceneCommand
  ): boolean {
    if (!this.#hasSlot(command)) {
      return false;
    }

    switch (command.action) {
      case "node-added":
        return this.#canAdd(command.nodes);
      case "node-removed":
      case "node-renamed":
      case "node-visibility":
        return this.#nodes.has(command.id);
      case "node-moved":
        return this.#canMove(command);
      case "actor-transformed":
        return this.actor(command.id) !== undefined;
      case "component-added":
        return this.canHoldComponents(command.actorId) &&
          !this.#owners.has(command.component.id) &&
          isPlainId(command.component.id) &&
          fitsDataLimit(command.component.data);
      case "component-removed":
      case "component-moved":
        return this.#owners.owns(command.actorId, command.id);
      case "component-changed":
        return this.#canChangeComponent(command);
      case "component-assets-changed":
        return this.#owners.has(command.id);
      case "connection-added":
        return this.#owners.has(command.componentId) &&
          isPlainId(command.connection.id) &&
          this.connection(command.componentId, command.connection.id) === undefined;
      case "connection-removed":
        return this.connection(command.componentId, command.id) !== undefined;
      case "actor-overridden":
      case "component-overridden":
        return this.#canOverride(command);
      case "environment-changed":
        return true;
    }
  }

  apply(
    command: SceneCommand
  ): void {
    switch (command.action) {
      case "node-added":
        this.#insert(command.nodes, command.beforeId);
        break;

      case "node-removed":
        for (const node of this.#nodes.remove(command.id)) {
          if (isSceneActor(node)) {
            this.#owners.forget(node);
          }
        }
        break;

      case "node-moved":
        this.#nodes.move(command.id, command.parentId, command.beforeId);
        if (command.transform !== undefined) {
          const { transform } = command;
          this.#updateActor(command.id, (actor) => {
            const { anchor: _anchor, ...unanchored } = actor;

            return {
              ...unanchored,
              transform: structuredClone(transform),
              ...command.anchor === undefined ?
                {} :
                { anchor: structuredClone(command.anchor) }
            };
          });
        }
        break;

      case "node-renamed":
        this.#nodes.update(command.id, (node) => {
          return {
            ...node,
            name: command.name
          };
        });
        break;

      case "node-visibility":
        this.#nodes.update(command.id, (node) => {
          return {
            ...node,
            visible: command.visible
          };
        });
        break;

      case "actor-transformed":
        this.#updateActor(command.id, (actor) => {
          return {
            ...actor,
            transform: SceneTransform.patch(command.transform).applyTo(actor.transform)
          };
        });
        break;

      case "component-added":
        this.#updateActor(command.actorId, (actor) => {
          return {
            ...actor,
            components: insertedBefore(
              actor.components,
              structuredClone(command.component),
              command.beforeId
            )
          };
        });
        this.#owners.add(command.component.id, command.actorId);
        break;

      case "component-removed":
        this.#updateActor(command.actorId, (actor) => {
          return {
            ...actor,
            components: actor.components.filter(({ id }) => id !== command.id)
          };
        });
        this.#owners.delete(command.id);
        break;

      case "component-moved":
        this.#updateActor(command.actorId, (actor) => {
          const moved = actor.components.find(({ id }) => id === command.id);

          return moved === undefined ? actor : {
            ...actor,
            components: insertedBefore(
              actor.components.filter(({ id }) => id !== command.id),
              moved,
              command.beforeId
            )
          };
        });
        break;

      case "component-changed":
        this.#updateComponent(command.id, (component) => {
          return {
            ...component,
            data: new ComponentChange(command).applyTo(component.data)
          };
        });
        break;

      case "component-assets-changed":
        this.#updateComponent(command.id, (component) => {
          return {
            ...component,
            assets: {
              ...component.assets,
              ...structuredClone(command.assets)
            }
          };
        });
        break;

      case "connection-added":
        this.#updateComponent(command.componentId, (component) => {
          return {
            ...component,
            connections: insertedBefore(
              component.connections ?? [],
              structuredClone(command.connection),
              command.beforeId
            )
          };
        });
        break;

      case "connection-removed":
        this.#updateComponent(command.componentId, (component) => {
          const { connections = [], ...rest } = component;
          const kept = connections.filter(({ id }) => id !== command.id);

          return kept.length === 0 ? rest : {
            ...rest,
            connections: kept
          };
        });
        break;

      case "actor-overridden":
      case "component-overridden":
        this.#updateActor(command.id, (actor) => {
          const { overrides: _overrides, ...rest } = actor;
          const overrides = OverrideChange.from(command).applyTo(actor.overrides);

          return overrides === undefined ? rest : {
            ...rest,
            overrides
          };
        });
        break;

      case "environment-changed":
        this.#environment = command.environment;
        break;
    }
  }

  load(
    snapshot: SceneSnapshot
  ): void {
    const problem = findNodeListProblem(snapshot.nodes, {
      node: () => undefined,
      hasComponent: () => false,
      isOuterParent: (node) => node.parentId === null,
      isOwnScene: () => false
    });
    if (problem !== null) {
      throw problem;
    }

    this.clear();
    this.#environment = snapshot.environment;
    this.#insert(snapshot.nodes, undefined);
  }

  clear(): void {
    this.#nodes.clear();
    this.#owners.clear();
    this.#environment = null;
  }

  toJSON(): SceneSnapshot {
    return ownedCopy({
      environment: this.#environment,
      nodes: [...this.#nodes.scan()]
    });
  }

  #peekOwner(
    componentId: string
  ): SceneActorView | undefined {
    const ownerId = this.#owners.owner(componentId);

    return ownerId === undefined ? undefined : this.actor(ownerId);
  }

  #hasSlot(
    command: SceneCommand
  ): boolean {
    switch (command.action) {
      case "node-added": {
        const [root] = command.nodes;

        return root !== undefined &&
          this.#nodes.isSiblingSlot(command.beforeId, root.parentId, root.id);
      }
      case "node-moved":
        return this.#nodes.isSiblingSlot(command.beforeId, command.parentId, command.id);
      case "component-added":
        return this.#isComponentSlot(command.beforeId, command.actorId, command.component.id);
      case "component-moved":
        return this.#isComponentSlot(command.beforeId, command.actorId, command.id);
      case "connection-added":
        return command.beforeId === undefined || (
          command.beforeId !== command.connection.id &&
          this.connection(command.componentId, command.beforeId) !== undefined
        );
      default:
        return true;
    }
  }

  #isComponentSlot(
    beforeId: string | undefined,
    actorId: string,
    id: string
  ): boolean {
    return beforeId === undefined || (
      beforeId !== id &&
      this.#owners.owns(actorId, beforeId)
    );
  }

  #canAdd(
    nodes: readonly SceneNodeView[]
  ): boolean {
    return nodes.length > 0 && findNodeListProblem(nodes, {
      node: (id) => this.node(id),
      hasComponent: (id) => this.#owners.has(id),
      isOuterParent: (node, index) => index === 0 && this.canContain(node.parentId),
      isOwnScene: (sceneId) => sceneId === this.#sceneId
    }) === null;
  }

  #canMove(
    command: NodeMovedCommand
  ): boolean {
    const node = this.#nodes.peek(command.id);
    if (
      node === undefined ||
      !this.#nodes.canMove(command.id, command.parentId, command.beforeId)
    ) {
      return false;
    }
    if (isSceneFolder(node)) {
      return command.transform === undefined && command.anchor === undefined;
    }

    return command.transform !== undefined && (
      command.anchor === undefined || (
        command.parentId !== null &&
        this.actor(command.parentId) !== undefined
      )
    );
  }

  #canChangeComponent(
    command: Extract<SceneCommand, { action: "component-changed"; }>
  ): boolean {
    const component = this.component(command.id);
    const change = ComponentChange.parse(command);

    return component !== undefined &&
      change !== null &&
      fitsDataLimit(change.applyTo(component.data));
  }

  #canOverride(
    command: OverrideCommand
  ): boolean {
    const actor = this.actor(command.id);
    const change = OverrideChange.from(command);

    return actor !== undefined &&
      isPrefabInstance(actor) &&
      !change.touchesNothing &&
      !change.contradicts &&
      fitsDataLimit(change.applyTo(actor.overrides) ?? {});
  }

  #insert(
    nodes: readonly SceneNodeView[],
    beforeId: string | undefined
  ): void {
    for (const [index, node] of nodes.entries()) {
      this.#nodes.add(node, index === 0 ? beforeId : undefined);
      if (isSceneActor(node)) {
        this.#owners.register(node);
      }
    }
  }

  #gameActor(
    actor: SceneActorView
  ): SceneActorJSON {
    const { kind: _kind, ...rest } = ownedCopy<SceneActorJSON>(actor);

    return {
      ...rest,
      parentId: this.actorParentId(actor.id)
    };
  }

  #updateActor(
    id: string,
    change: (actor: SceneActorView) => SceneActorView
  ): void {
    this.#nodes.update(id, (node) => (isSceneActor(node) ? change(node) : node));
  }

  #updateComponent(
    id: string,
    change: (component: SceneComponentView) => SceneComponentView
  ): void {
    const ownerId = this.#owners.owner(id);
    if (ownerId === undefined) {
      return;
    }

    this.#updateActor(ownerId, (actor) => {
      return {
        ...actor,
        components: actor.components.map(
          (component) => (component.id === id ? change(component) : component)
        )
      };
    });
  }
}
