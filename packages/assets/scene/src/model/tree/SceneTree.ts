// Import Third-party Dependencies
import {
  findNextId,
  insertedBefore,
  OrderedTree
} from "@jolly-pixel/asset.common";
import { InstancePath } from "@jolly-pixel/ecs";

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
} from "../types.ts";
import type { OverrideGroup } from "../changes/OverrideChange.ts";
import {
  acceptsSceneCommand,
  applySceneCommand,
  placeSceneCommand,
  type SceneStore
} from "../command/sceneCommands.ts";
import { ComponentOwners } from "./ComponentOwners.ts";
import { ownedCopy } from "../ownedCopy.ts";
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
import { findNodeListProblem } from "./nodeListProblems.ts";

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
  | "nearestActor"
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
  | "canAdd"
  | "canMove"
  | "isSiblingSlot"
  | "reaches"
  | "toJSON"
>;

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
  #store: SceneStore = {
    insert: (nodes, beforeId) => this.#insert(nodes, beforeId),
    remove: (id) => {
      for (const node of this.#nodes.remove(id)) {
        if (isSceneActor(node)) {
          this.#owners.forget(node);
        }
      }
    },
    move: (id, parentId, beforeId) => this.#nodes.move(id, parentId, beforeId),
    updateNode: (id, change) => this.#nodes.update(id, change),
    updateActor: (id, change) => this.#updateActor(id, change),
    updateComponent: (id, change) => this.#updateComponent(id, change),
    addComponent: (actorId, component, beforeId) => {
      this.#updateActor(actorId, (actor) => {
        return {
          ...actor,
          components: insertedBefore(actor.components, structuredClone(component), beforeId)
        };
      });
      this.#owners.add(component.id, actorId);
    },
    removeComponent: (actorId, id) => {
      this.#updateActor(actorId, (actor) => {
        return {
          ...actor,
          components: actor.components.filter((component) => component.id !== id)
        };
      });
      this.#owners.delete(id);
    },
    changeEnvironment: (environment) => {
      this.#environment = environment;
    }
  };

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

  nearestActor(
    id: string | null
  ): string | null {
    if (id === null || this.actor(id) !== undefined) {
      return id;
    }

    return this.actorParentId(id);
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

  reaches(
    group: OverrideGroup,
    path: string
  ): boolean {
    const nested = InstancePath.parse(path);
    if (nested !== null) {
      return this.actor(nested.instanceId)?.prefab !== undefined;
    }

    return group === "actors" ?
      this.has(path) :
      this.component(path) !== undefined;
  }

  canAdd(
    nodes: readonly SceneNodeView[]
  ): boolean {
    return nodes.length > 0 && findNodeListProblem(nodes, {
      node: (id) => this.node(id),
      hasComponent: (id) => this.#owners.has(id),
      isOuterParent: (node, index) => index === 0 && this.canContain(node.parentId),
      isOwnScene: (sceneId) => sceneId === this.#sceneId
    }) === null;
  }

  canMove(
    id: string,
    parentId: string | null,
    beforeId: string | undefined
  ): boolean {
    return this.#nodes.canMove(id, parentId, beforeId);
  }

  isSiblingSlot(
    beforeId: string | undefined,
    parentId: string | null,
    id: string
  ): boolean {
    return this.#nodes.isSiblingSlot(beforeId, parentId, id);
  }

  placeable(
    command: SceneCommand
  ): SceneCommand {
    return placeSceneCommand(this, command);
  }

  accepts(
    command: SceneCommand
  ): boolean {
    return acceptsSceneCommand(this, command);
  }

  apply(
    command: SceneCommand
  ): void {
    applySceneCommand(this.#store, command);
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
