// Import Internal Dependencies
import {
  ActorTree,
  linkActor,
  unlinkActor
} from "./ActorTree.ts";
import { Transform } from "./transform/Transform.ts";
import { ActorComponents } from "./ActorComponents.ts";
import { RenderHints } from "./RenderHints.ts";
import { LayerMask } from "./LayerMask.ts";
import {
  LiveRef,
  type ActorRef,
  type ActorRefOptions,
  type ComponentRef,
  type ComponentRefOptions
} from "./LiveRef.ts";
import { ActorSearch } from "./ActorSearch.ts";
import { liveAncestors } from "./liveAncestors.ts";
import type { World, WorldDefaultContext } from "../systems/World.ts";
import type { BackendActorNode } from "../systems/SceneBackend.ts";
import type {
  ActorComponent,
  HookedComponent
} from "./ActorComponent.ts";
import type { ComponentClass } from "../components/types.ts";
import type { ComponentTypes } from "../components/ComponentTypes.ts";

type ComponentConstructor = new (actor: Actor<any>, ...args: any[]) => ActorComponent<any>;

type RequiresOptions<T extends ComponentConstructor> =
  T extends new (actor: Actor<any>, options: infer O, ...args: any[]) => any
    ? undefined extends O ? false : true
    : false;

type ComponentOptionsArgs<T extends ComponentConstructor> =
  RequiresOptions<T> extends true
    ? [options: ConstructorParameters<T>[1]]
    : [options?: ConstructorParameters<T>[1]];

export type ActorStatus = "alive" | "pending" | "destroyed";

export interface ActorOptions<
  TContext = WorldDefaultContext
> {
  name: string;
  parent?: Actor<TContext> | null;
  visible?: boolean;
  /**
   * @default LayerMask.DEFAULT
   */
  layers?: LayerMask;
  persistentId?: string;
  persistent?: boolean;
  /**
   * @default the hints of the parent
   */
  render?: RenderHints;
}

export class Actor<
  TContext = WorldDefaultContext
> extends ActorTree<TContext> {
  world: World<any, TContext>;

  readonly id: number;
  readonly persistentId: string;
  persistent: boolean;

  readonly components = new ActorComponents();
  readonly render: RenderHints;
  readonly node: BackendActorNode;
  readonly transform: Transform;

  #name: string;
  #layers: LayerMask;
  #parent: Actor<TContext> | null;
  #active = true;
  #awoken = false;
  #status: ActorStatus = "alive";

  constructor(
    world: World<any, TContext>,
    options: ActorOptions<TContext>
  ) {
    super();
    const {
      name,
      parent = null,
      visible = true,
      layers = LayerMask.DEFAULT,
      persistentId,
      persistent = false,
      render = parent?.render ?? RenderHints.NONE
    } = options;

    if (
      parent !== null &&
      parent.pendingForDestruction
    ) {
      throw new Error("Cannot add actor to a parent that is pending for destruction.");
    }

    const { actors, graph } = world.sceneManager;
    this.world = world;
    this.id = actors.nextActorId();
    this.#name = name;
    this.#parent = parent;
    this.persistentId = persistentId ?? actors.newPersistentId();
    this.persistent = persistent;
    this.render = render;

    this.node = graph.createNode(this);
    this.node.rename(name);
    this.#layers = layers;
    this.node.applyLayers(layers);

    this.transform = new Transform(this.node);
    this.transform.visible = visible;

    actors.attach(this);
    linkActor(parent ?? actors.tree, this);
    this.transform.attach(parent?.transform ?? null);
  }

  get parent(): Actor<TContext> | null {
    return this.#parent;
  }

  get name(): string {
    return this.#name;
  }

  set name(
    name: string
  ) {
    if (this.#name !== name) {
      const previousName = this.#name;
      this.#name = name;
      this.node.rename(name);
      this.world.sceneManager.actors.renamed(this, previousName);
    }
  }

  get layers(): LayerMask {
    return this.#layers;
  }

  set layers(
    layers: LayerMask
  ) {
    if (!this.#layers.equals(layers)) {
      this.#layers = layers;
      this.node.applyLayers(layers);
    }
  }

  get status(): ActorStatus {
    return this.#status;
  }

  get pendingForDestruction(): boolean {
    return this.#status !== "alive";
  }

  get awoken(): boolean {
    return this.#awoken;
  }

  get active(): boolean {
    return this.#active;
  }

  set active(
    active: boolean
  ) {
    if (this.#active !== active) {
      this.#active = active;
      this.world.sceneManager.actors.reschedule(this);
    }
  }

  get activeInHierarchy(): boolean {
    return this.#active && (this.parent?.activeInHierarchy ?? true);
  }

  get root(): Actor<TContext> {
    return this.parent?.root ?? this;
  }

  hasDescendant(
    actor: Actor<TContext>
  ): boolean {
    let ancestor = actor.parent;
    while (ancestor !== null) {
      if (ancestor === this) {
        return true;
      }
      ancestor = ancestor.parent;
    }

    return false;
  }

  addComponent<T extends ComponentConstructor>(
    componentClass: T,
    ...args: ComponentOptionsArgs<T>
  ): this {
    this.addComponentAndGet(componentClass, ...args);

    return this;
  }

  addComponentAndGet<T extends ComponentConstructor>(
    componentClass: T,
    ...args: ComponentOptionsArgs<T>
  ): InstanceType<T> {
    const component: HookedComponent = new componentClass(this, args[0]);
    if (this.#awoken && component.live) {
      component.bind?.();
      component.awake?.();
    }

    return component as InstanceType<T>;
  }

  findComponent<TName extends keyof ComponentTypes>(
    typeName: TName
  ): ComponentTypes[TName] | null;
  findComponent<T extends ActorComponent<any>>(
    typeNameOrClass: string | ComponentClass<T>
  ): T | null;
  findComponent(
    typeNameOrClass: string | ComponentClass
  ): ActorComponent<any> | null {
    return this.components.find(typeNameOrClass);
  }

  findComponents<T extends ActorComponent<any>>(
    componentClass: ComponentClass<T>
  ): IterableIterator<T> {
    return this.components.matching(componentClass);
  }

  hasComponent(
    typeNameOrClass: string | ComponentClass
  ): boolean {
    return this.components.find(typeNameOrClass) !== null;
  }

  ensureComponent<T extends ComponentConstructor>(
    componentClass: T,
    ...args: ComponentOptionsArgs<T>
  ): InstanceType<T> {
    for (const component of this.components) {
      if (isInstance(component, componentClass)) {
        return component;
      }
    }

    return this.addComponentAndGet(componentClass, ...args);
  }

  removeComponent(
    componentOrClass: ActorComponent<any> | ComponentClass
  ): boolean {
    const component = typeof componentOrClass === "function" ?
      this.components.find(componentOrClass) :
      componentOrClass;
    if (
      component === null ||
      component.actor !== this ||
      component.pendingForDestruction
    ) {
      return false;
    }

    component.markDestructionPending();

    return true;
  }

  findComponentInChildren<T extends ActorComponent<any>>(
    componentClass: ComponentClass<T>
  ): T | null {
    return this.findComponentsInChildren(componentClass).next().value ?? null;
  }

  * findComponentsInChildren<T extends ActorComponent<any>>(
    componentClass: ComponentClass<T>
  ): IterableIterator<T> {
    for (const { actor } of this.walk()) {
      if (!actor.pendingForDestruction) {
        yield* actor.components.matching(componentClass);
      }
    }
  }

  findComponentInParent<T extends ActorComponent<any>>(
    componentClass: ComponentClass<T>
  ): T | null {
    return this.findComponentsInParent(componentClass).next().value ?? null;
  }

  * findComponentsInParent<T extends ActorComponent<any>>(
    componentClass: ComponentClass<T>
  ): IterableIterator<T> {
    for (const ancestor of liveAncestors(this)) {
      yield* ancestor.components.matching(componentClass);
    }
  }

  findAncestor(
    name: string
  ): Actor<TContext> | null {
    for (const ancestor of liveAncestors(this)) {
      if (ancestor.name === name) {
        return ancestor;
      }
    }

    return null;
  }

  findSibling(
    name: string
  ): Actor<TContext> | null {
    for (const sibling of this.parent ?? this.world.sceneManager.tree) {
      if (sibling !== this && sibling.name === name) {
        return sibling;
      }
    }

    return null;
  }

  componentRef<TName extends keyof ComponentTypes>(
    typeName: TName,
    options?: ComponentRefOptions
  ): ComponentRef<ComponentTypes[TName]>;
  componentRef<T extends ActorComponent<any>>(
    typeNameOrClass: string | ComponentClass<T>,
    options?: ComponentRefOptions
  ): ComponentRef<T>;
  componentRef(
    typeNameOrClass: string | ComponentClass,
    options: ComponentRefOptions = {}
  ): ComponentRef {
    const { scope = "self", actor: pattern } = options;
    const { actors } = this.world.sceneManager;
    const search = new ActorSearch(this, scope, pattern);

    return new LiveRef(actors, {
      find: () => search.findComponent(typeNameOrClass),
      hasStarted: (component) => actors.hasStarted(component)
    });
  }

  actorRef(
    pattern: string,
    options: ActorRefOptions = {}
  ): ActorRef<TContext> {
    const { scope = "scene" } = options;
    const search = new ActorSearch(this, scope, pattern);

    return new LiveRef(this.world.sceneManager.actors, {
      find: () => search.first(),
      hasStarted: (actor) => actor.awoken
    });
  }

  awake() {
    this.components.awake();
    this.#awoken = true;
  }

  update(
    deltaTime: number,
    alpha = 0
  ) {
    if (!this.pendingForDestruction) {
      this.components.update(deltaTime, alpha);
    }
  }

  fixedUpdate(
    deltaTime: number,
    stepIndex = 0
  ) {
    if (!this.pendingForDestruction) {
      this.components.fixedUpdate(deltaTime, stepIndex);
    }
  }

  override toString(): string {
    return `${this.name}:${this.id}-${this.persistentId}`;
  }

  destroy() {
    if (this.#status === "destroyed") {
      return;
    }
    this.#status = "destroyed";

    const { actors } = this.world.sceneManager;
    actors.detach(this);
    for (const child of [...this.children]) {
      child.destroy();
    }
    this.components.destroy();

    unlinkActor(this.#parent ?? actors.tree, this);
    this.transform.detach();
    this.node.dispose();
  }

  markDestructionPending() {
    if (this.#status !== "alive") {
      return;
    }
    this.#status = "pending";

    this.world.sceneManager.actors.destroyActorLater(this);
    for (const child of this.children) {
      child.markDestructionPending();
    }
  }

  reparent(
    newParent: Actor<TContext> | null,
    keepLocal = false
  ) {
    if (this.pendingForDestruction) {
      throw new Error("Cannot reparent destroyed actor");
    }
    if (newParent?.pendingForDestruction) {
      throw new Error("Cannot reparent actor to destroyed actor");
    }

    const { actors } = this.world.sceneManager;
    this.transform.attach(newParent?.transform ?? null, !keepLocal);
    unlinkActor(this.#parent ?? actors.tree, this);
    this.#parent = newParent;
    linkActor(newParent ?? actors.tree, this);

    actors.moved(this);
  }
}

function isInstance<T extends ComponentConstructor>(
  component: ActorComponent<any>,
  componentClass: T
): component is InstanceType<T> {
  return component instanceof componentClass;
}
