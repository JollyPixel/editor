// Import Third-party Dependencies
import {
  findNextId,
  insertedBefore,
  OrderedTree
} from "@jolly-pixel/asset.common";
import {
  InstancePath,
  RenderHints
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  SceneActorView,
  SceneCommand,
  SceneComponentView,
  SceneConnectionView,
  SceneEnvironmentView,
  SceneFolderView,
  SceneNodeJSON,
  SceneNodeView,
  SceneRenderHintsJSON,
  SceneSnapshot,
  SceneTemplateView
} from "../types.ts";
import type { OverrideGroup } from "../changes/OverrideChange.ts";
import { sceneCommandSpec } from "../command/sceneCommands.ts";
import type { SceneStore } from "../command/SceneCommandSpec.ts";
import { ComponentOwners } from "./ComponentOwners.ts";
import { ownedCopy } from "../ownedCopy.ts";
import { rebindActor } from "./sceneReferences.ts";
import {
  isPlainActor,
  isPrefabInstance,
  isSceneActor,
  isSceneFolder,
  isSceneInstance,
  isSceneTemplate
} from "./sceneNodes.ts";
import { copySubtree } from "./subtreeCopy.ts";
import { findNodeListProblem } from "./nodeListProblems.ts";

export type SceneTreeReader = Omit<SceneTree, "apply" | "load" | "clear" | "rebind">;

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
    updateActor: (id, change) => this.#nodes.update(
      id,
      (node) => (isPlainActor(node) ? change(node) : node)
    ),
    updateComponents: (ownerId, change) => this.#updateComponents(ownerId, change),
    updateComponent: (id, change) => this.#updateComponent(id, change),
    addComponent: (actorId, component, beforeId) => {
      this.#updateComponents(
        actorId,
        (components) => insertedBefore(components, structuredClone(component), beforeId)
      );
      this.#owners.add(component.id, actorId);
    },
    removeComponent: (actorId, id) => {
      this.#updateComponents(
        actorId,
        (components) => components.filter((component) => component.id !== id)
      );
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

  template(
    id: string
  ): SceneTemplateView | undefined {
    const node = this.#nodes.peek(id);

    return node !== undefined && isSceneTemplate(node) ? node : undefined;
  }

  * templates(): IterableIterator<SceneTemplateView> {
    for (const node of this.#nodes.peekChildren(null)) {
      if (isSceneTemplate(node)) {
        yield node;
      }
    }
  }

  * scopedNodes(
    templateId: string | null
  ): IterableIterator<SceneNodeView> {
    if (templateId !== null) {
      if (this.template(templateId) !== undefined) {
        yield* this.#nodes.peekSubtree(templateId);
      }

      return;
    }

    for (const root of this.#nodes.peekChildren(null)) {
      if (!isSceneTemplate(root)) {
        yield* this.#nodes.peekSubtree(root.id);
      }
    }
  }

  * scopedActors(
    templateId: string | null
  ): IterableIterator<SceneActorView> {
    for (const node of this.scopedNodes(templateId)) {
      if (isSceneActor(node)) {
        yield node;
      }
    }
  }

  canTransform(
    id: string
  ): boolean {
    return this.actor(id) !== undefined && this.template(id) === undefined;
  }

  findTemplateId(
    id: string | null
  ): string | null {
    if (id === null || !this.has(id)) {
      return null;
    }

    let rootId = id;
    for (const ancestorId of this.#nodes.ancestorIds(id)) {
      rootId = ancestorId;
    }

    return this.template(rootId) === undefined ? null : rootId;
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

  holdsLock(
    id: string
  ): boolean {
    return this.node(id)?.locked === true;
  }

  isLocked(
    id: string
  ): boolean {
    const nodeId = InstancePath.parse(id)?.instanceId ?? id;
    if (this.holdsLock(nodeId)) {
      return true;
    }

    for (const ancestorId of this.#nodes.ancestorIds(nodeId)) {
      if (this.holdsLock(ancestorId)) {
        return true;
      }
    }

    return false;
  }

  renderHints(
    id: string
  ): RenderHints {
    const parentId = this.actorParentId(id);
    const inherited = parentId === null ? RenderHints.NONE : this.renderHints(parentId);
    const reference = this.actor(id)?.template;
    const template = reference === undefined || reference.scene !== undefined ?
      undefined :
      this.template(reference.id);

    return inherited
      .inherit(this.localRenderHints(id))
      .inherit(template?.render);
  }

  localRenderHints(
    id: string
  ): SceneRenderHintsJSON | undefined {
    const layers = [this.node(id)?.render];
    for (const ancestorId of this.#nodes.ancestorIds(id)) {
      const folder = this.folder(ancestorId);
      if (folder === undefined) {
        break;
      }
      layers.push(folder.render);
    }
    const hints: SceneRenderHintsJSON = Object.assign({}, ...layers.reverse());

    return Object.keys(hints).length === 0 ? undefined : hints;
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

    return copySubtree(source, this.childNames(root.parentId));
  }

  childNames(
    id: string | null
  ): Set<string> {
    return new Set(this.#nodes.peekChildren(id).map(({ name }) => name));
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

  rebind(
    idMap: ReadonlyMap<string, string>
  ): void {
    for (const actor of [...this.actors()]) {
      this.#nodes.update(actor.id, (node) => (isSceneActor(node) ? rebindActor(node, idMap) : node));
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
      const instance = this.actor(nested.instanceId);

      return instance !== undefined && isSceneInstance(instance);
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
    if (!("beforeId" in command) || (sceneCommandSpec(command).slot?.(this, command) ?? true)) {
      return command;
    }

    const { beforeId: _beforeId, ...placed } = command;

    return placed;
  }

  accepts(
    command: SceneCommand
  ): boolean {
    const spec = sceneCommandSpec(command);

    return (spec.slot?.(this, command) ?? true) && spec.accepts(this, command);
  }

  apply(
    command: SceneCommand
  ): void {
    sceneCommandSpec(command).apply(this.#store, command);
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

  #updateComponents(
    ownerId: string,
    change: (components: readonly SceneComponentView[]) => readonly SceneComponentView[]
  ): void {
    this.#nodes.update(ownerId, (node) => (isSceneActor(node) ?
      {
        ...node,
        components: change(node.components)
      } :
      node));
  }

  #updateComponent(
    id: string,
    change: (component: SceneComponentView) => SceneComponentView
  ): void {
    const ownerId = this.#owners.owner(id);
    if (ownerId === undefined) {
      return;
    }

    this.#updateComponents(ownerId, (components) => components.map(
      (component) => (component.id === id ? change(component) : component)
    ));
  }
}
