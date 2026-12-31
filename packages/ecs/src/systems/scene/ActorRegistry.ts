// Import Internal Dependencies
import {
  type Actor,
  ActorTree
} from "../../actor/index.ts";
import type { WorldDefaultContext } from "../World.ts";
import { actorInternals } from "../../actor/Actor.ts";
import {
  type HookedComponent,
  lifecycleOf
} from "../../actor/ActorComponent.ts";
import type { RefBinding } from "../../actor/RefBinding.ts";
import { IntegerIncrement } from "../generators/IntegerIncrement.ts";
import { randomPersistentId } from "../generators/randomPersistentId.ts";
import type { SceneGraph } from "./SceneGraph.ts";
import { ActorNames } from "./ActorNames.ts";

export class ActorRegistry<
  TContext = WorldDefaultContext
> {
  readonly tree = new ActorTree<TContext>();

  #graph: SceneGraph;
  #revision = 0;
  #actorIds = new IntegerIncrement();
  #componentIds = new IntegerIncrement();
  #actors = new Map<string, Actor<TContext>>();
  #names = new ActorNames<TContext>();
  #updatingActors: readonly Actor<TContext>[] = [];
  #frameActors: readonly Actor<TContext>[] = [];
  #actorsToAwake: Actor<TContext>[] = [];
  #componentsToStart = new Set<HookedComponent>();
  #componentsToDestroy: HookedComponent[] = [];
  #actorsToDestroy = new Set<Actor<TContext>>();
  #bindings = new Set<RefBinding<any>>();

  constructor(
    graph: SceneGraph
  ) {
    this.#graph = graph;
  }

  has(
    actor: Actor<TContext>
  ): boolean {
    return this.#actors.get(actor.persistentId) === actor;
  }

  find(
    persistentId: string
  ): Actor<TContext> | null {
    return this.#actors.get(persistentId) ?? null;
  }

  get revision(): number {
    return this.#revision;
  }

  named(
    name: string
  ): Actor<TContext>[] {
    return this.#names.find(name);
  }

  get updating(): boolean {
    return this.#updatingActors.length > 0;
  }

  nextActorId(): number {
    return this.#actorIds.next();
  }

  nextComponentId(): number {
    return this.#componentIds.next();
  }

  newPersistentId(): string {
    let id: string;
    do {
      id = randomPersistentId();
    }
    while (this.#actors.has(id));

    return id;
  }

  attach(
    actor: Actor<TContext>
  ): void {
    if (this.#actors.has(actor.persistentId)) {
      throw new Error(
        `Actor persistent id "${actor.persistentId}" is already in use.`
      );
    }

    this.#actors.set(actor.persistentId, actor);
    this.#names.add(actor.name, actor);
    this.#actorsToAwake.push(actor);
    this.#revision++;
  }

  detach(
    actor: Actor<TContext>
  ): void {
    if (this.has(actor)) {
      this.#actors.delete(actor.persistentId);
      this.#names.delete(actor.name, actor);
      this.#stopUpdating(actor);
      this.#revision++;
    }
  }

  renamed(
    actor: Actor<TContext>,
    previousName: string
  ): void {
    if (this.has(actor)) {
      this.#names.delete(previousName, actor);
      this.#names.add(actor.name, actor);
      this.#revision++;
    }
  }

  moved(
    actor: Actor<TContext>
  ): void {
    this.#revision++;
    this.reschedule(actor);
  }

  requireUpdate(
    component: HookedComponent
  ): void {
    if (this.#componentsToStart.has(component)) {
      return;
    }

    const { actor } = component;
    const components = actorInternals.components(actor);
    const wasUpdating = components.updating;
    components.requireUpdate(component, component.needUpdate);

    if (
      components.updating !== wasUpdating &&
      this.has(actor)
    ) {
      this.#reschedule(actor);
    }
  }

  reschedule(
    actor: Actor<TContext>
  ): void {
    this.#reschedule(actor);
    for (const { actor: descendant } of actor.walk()) {
      this.#reschedule(descendant);
    }
  }

  #reschedule(
    actor: Actor<TContext>
  ): void {
    if (
      this.has(actor) &&
      actorInternals.components(actor).updating &&
      actor.activeInHierarchy
    ) {
      this.#startUpdating(actor);
    }
    else {
      this.#stopUpdating(actor);
    }
  }

  destroyActorLater(
    actor: Actor<TContext>
  ): void {
    this.#actorsToDestroy.add(actor);
    this.#revision++;
  }

  attachComponent(
    component: HookedComponent
  ): void {
    actorInternals.components(component.actor).attach(component);
    this.#componentsToStart.add(component);
    this.#revision++;
  }

  detachComponent(
    component: HookedComponent
  ): void {
    this.#componentsToStart.delete(component);
    actorInternals.components(component.actor).detach(component);
    this.#revision++;
  }

  destroyLater(
    component: HookedComponent
  ): void {
    this.#componentsToDestroy.push(component);
    this.#revision++;
    this.#componentsToStart.delete(component);
  }

  addBinding(
    binding: RefBinding<any>
  ): void {
    this.#bindings.add(binding);
  }

  removeBinding(
    binding: RefBinding<any>
  ): void {
    this.#bindings.delete(binding);
  }

  hasStarted(
    component: HookedComponent
  ): boolean {
    return !this.#componentsToStart.has(component);
  }

  awake(): void {
    while (this.#actorsToAwake.length > 0) {
      const actors = this.#actorsToAwake;
      this.#actorsToAwake = [];
      for (const actor of actors) {
        const components = actorInternals.components(actor);
        if (this.has(actor) && !components.awoken) {
          components.awake();
        }
      }
    }
  }

  beginFrame(): void {
    this.#destroyRemoved();
    this.awake();
    this.#startComponents();
    for (const binding of this.#bindings) {
      binding.sync();
    }
    this.#frameActors = this.#updatingActors;
  }

  fixedUpdate(
    deltaTime: number,
    stepIndex: number
  ): void {
    for (const actor of this.#frameActors) {
      actorInternals.components(actor).fixedUpdate(deltaTime, stepIndex);
    }
  }

  update(
    deltaTime: number,
    alpha: number
  ): void {
    for (const actor of this.#frameActors) {
      actorInternals.components(actor).update(deltaTime, alpha);
    }
  }

  endFrame(): void {
    this.#destroyRemoved();
  }

  #destroyRemoved(): void {
    for (const binding of this.#bindings) {
      binding.releaseStale();
    }

    const components = this.#componentsToDestroy;
    if (components.length > 0) {
      this.#componentsToDestroy = [];
      for (const component of components) {
        lifecycleOf(component).destroy();
      }
    }

    const actors = this.#actorsToDestroy;
    if (actors.size > 0) {
      this.#actorsToDestroy = new Set();
      this.#destroyRoots(actors);
    }
  }

  clear(): void {
    for (const actor of [...this.tree.children]) {
      if (!actor.persistent || !actor.live) {
        actorInternals.destroy(actor);
      }
    }

    this.#graph.prune(
      this.tree.children.map((actor) => actor.node)
    );

    for (const component of this.#componentsToStart) {
      if (!this.has(component.actor)) {
        this.#componentsToStart.delete(component);
      }
    }
    this.#componentsToDestroy = this.#componentsToDestroy.filter(
      (component) => this.has(component.actor)
    );
    for (const actor of this.#actorsToDestroy) {
      if (!this.has(actor)) {
        this.#actorsToDestroy.delete(actor);
      }
    }
    this.#frameActors = this.#updatingActors;
  }

  #destroyRoots(
    actors: ReadonlySet<Actor<TContext>>
  ): void {
    for (const actor of actors) {
      if (
        this.has(actor) &&
        (actor.parent === null || !actors.has(actor.parent))
      ) {
        actorInternals.destroy(actor);
      }
    }
  }

  #startUpdating(
    actor: Actor<TContext>
  ): void {
    const actors = this.#updatingActors;
    let low = 0;
    let high = actors.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (actors[middle].id < actor.id) {
        low = middle + 1;
      }
      else {
        high = middle;
      }
    }

    if (actors[low] !== actor) {
      this.#updatingActors = actors.toSpliced(low, 0, actor);
    }
  }

  #stopUpdating(
    actor: Actor<TContext>
  ): void {
    const index = this.#updatingActors.indexOf(actor);
    if (index !== -1) {
      this.#updatingActors = this.#updatingActors.toSpliced(index, 1);
    }
  }

  #startComponents(): void {
    for (const component of this.#componentsToStart) {
      const components = actorInternals.components(component.actor);
      if (components.awoken && lifecycleOf(component).ready) {
        this.#componentsToStart.delete(component);
        this.requireUpdate(component);
        components.run(component, component.start);
      }
    }
  }
}
