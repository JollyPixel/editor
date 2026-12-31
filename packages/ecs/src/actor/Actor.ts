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
  type ComponentSearchOptions
} from "./LiveRef.ts";
import { ActorSearch } from "./ActorSearch.ts";
import type { World, WorldDefaultContext } from "../systems/World.ts";
import type { BackendActorNode } from "../systems/SceneBackend.ts";
import {
  type ActorComponent,
  type HookedComponent,
  lifecycleOf
} from "./ActorComponent.ts";
import type {
  ComponentClass,
  ComponentConstructor,
  ComponentOptionsArgs
} from "../components/types.ts";
import type { ComponentTypes } from "../components/ComponentTypes.ts";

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

export interface ActorInternals {
  components(
    actor: Actor<any>
  ): ActorComponents;
  destroy(
    actor: Actor<any>
  ): void;
}

let internals: ActorInternals;

export class Actor<
  TContext = WorldDefaultContext
> extends ActorTree<TContext> {
  static {
    internals = {
      components: (actor) => actor.#components,
      destroy: (actor) => actor.#destroy()
    };
  }

  readonly world: World<any, TContext>;

  readonly id: number;
  readonly persistentId: string;
  persistent: boolean;

  readonly render: RenderHints;
  readonly node: BackendActorNode;
  readonly transform: Transform;

  #components: ActorComponents;
  #name: string;
  #layers: LayerMask;
  #parent: Actor<TContext> | null;
  #active = true;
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
      !parent.live
    ) {
      throw new Error("Cannot add actor to a destroyed parent.");
    }

    const { actors, graph } = world.sceneManager;
    this.world = world;
    this.id = actors.nextActorId();
    this.#name = name;
    this.#parent = parent;
    this.persistentId = persistentId ?? actors.newPersistentId();
    this.persistent = persistent;
    this.#components = new ActorComponents(this, parent !== null && parent.#components.containsErrors);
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

  get components(): Iterable<ActorComponent<any>> {
    return this.#components;
  }

  get live(): boolean {
    return this.#status === "alive";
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
    if (this.#components.awoken) {
      this.#components.awakeOne(component);
    }

    return component as InstanceType<T>;
  }

  findComponent<TName extends keyof ComponentTypes>(
    typeName: TName,
    options?: ComponentSearchOptions
  ): ComponentTypes[TName] | null;
  findComponent<T extends ActorComponent<any>>(
    typeNameOrClass: string | ComponentClass<T>,
    options?: ComponentSearchOptions
  ): T | null;
  findComponent(
    typeNameOrClass: string | ComponentClass,
    options?: ComponentSearchOptions
  ): ActorComponent<any> | null {
    return this.#searched(options).find(typeNameOrClass);
  }

  findComponents<T extends ActorComponent<any>>(
    componentClass: ComponentClass<T>,
    options?: ComponentSearchOptions
  ): IterableIterator<T> {
    return this.#searched(options).matching(componentClass);
  }

  #searched(
    options: ComponentSearchOptions = {}
  ): ActorComponents | ActorSearch<TContext> {
    const { scope = "self", actor: pattern } = options;

    return scope === "self" ?
      this.#components :
      new ActorSearch(this, scope, pattern);
  }

  hasComponent(
    typeNameOrClass: string | ComponentClass
  ): boolean {
    return this.#components.find(typeNameOrClass) !== null;
  }

  removeComponent(
    componentOrClass: ActorComponent<any> | ComponentClass
  ): boolean {
    const component = typeof componentOrClass === "function" ?
      this.#components.find(componentOrClass) :
      componentOrClass;

    return component !== null &&
      component.actor === this &&
      lifecycleOf(component).remove();
  }

  findAncestor(
    name: string
  ): Actor<TContext> | null {
    for (const ancestor of new ActorSearch(this, "ancestors")) {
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
    options?: ComponentSearchOptions
  ): ComponentRef<ComponentTypes[TName]>;
  componentRef<T extends ActorComponent<any>>(
    typeNameOrClass: string | ComponentClass<T>,
    options?: ComponentSearchOptions
  ): ComponentRef<T>;
  componentRef(
    typeNameOrClass: string | ComponentClass,
    options: ComponentSearchOptions = {}
  ): ComponentRef {
    const { scope = "self", actor: pattern } = options;
    const { actors } = this.world.sceneManager;
    const search = new ActorSearch(this, scope, pattern);

    return new LiveRef(actors, {
      find: () => search.find(typeNameOrClass),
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
      hasStarted: (actor) => actor.#components.awoken
    });
  }

  override toString(): string {
    return `${this.name}:${this.id}-${this.persistentId}`;
  }

  destroy(): void {
    if (this.#status !== "alive") {
      return;
    }

    this.#markPending();
    this.world.invalidate();
  }

  #markPending(): void {
    if (this.#status !== "alive") {
      return;
    }
    this.#status = "pending";

    this.world.sceneManager.actors.destroyActorLater(this);
    for (const child of this.children) {
      child.#markPending();
    }
  }

  #destroy(): void {
    if (this.#status === "destroyed") {
      return;
    }
    this.#status = "destroyed";

    const { actors } = this.world.sceneManager;
    actors.detach(this);
    for (const child of [...this.children]) {
      child.#destroy();
    }
    this.#components.destroy();

    unlinkActor(this.#parent ?? actors.tree, this);
    this.transform.detach();
    this.node.dispose();
  }

  reparent(
    newParent: Actor<TContext> | null,
    keepLocal = false
  ) {
    if (!this.live) {
      throw new Error("Cannot reparent destroyed actor");
    }
    if (newParent?.live === false) {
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

export { internals as actorInternals };
