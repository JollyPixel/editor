// Import Internal Dependencies
import type { Actor } from "./Actor.ts";
import {
  type ActorComponent,
  type HookedComponent,
  lifecycleOf
} from "./ActorComponent.ts";
import type { ComponentClass } from "../components/types.ts";

export type ComponentCallback<
  TOwner,
  TArgs extends unknown[],
  TResult = unknown
> = (
  this: TOwner,
  ...args: TArgs
) => TResult;

export class ActorComponents implements Iterable<HookedComponent> {
  #all: HookedComponent[] = [];
  #updating: readonly HookedComponent[] = [];
  #actor: Actor<any>;
  #containsErrors: boolean;
  #awoken = false;

  constructor(
    actor: Actor<any>,
    containsErrors: boolean
  ) {
    this.#actor = actor;
    this.#containsErrors = containsErrors;
  }

  get containsErrors(): boolean {
    return this.#containsErrors;
  }

  get updating(): boolean {
    return this.#updating.length > 0;
  }

  get awoken(): boolean {
    return this.#awoken;
  }

  attach(
    component: HookedComponent
  ): void {
    this.#all.push(component);
  }

  detach(
    component: HookedComponent
  ): void {
    const index = this.#all.indexOf(component);
    if (index !== -1) {
      this.#all.splice(index, 1);
    }
  }

  requireUpdate(
    component: HookedComponent,
    required: boolean
  ): void {
    const index = this.#updating.indexOf(component);
    if (required === (index !== -1)) {
      return;
    }

    this.#updating = required ?
      [...this.#updating, component] :
      this.#updating.toSpliced(index, 1);
  }

  find<T extends ActorComponent<any>>(
    type: string | ComponentClass<T>
  ): T | null {
    for (const component of this) {
      const matches = typeof type === "string" ?
        component.typeName === type :
        component instanceof type;
      if (matches) {
        return component as T;
      }
    }

    return null;
  }

  * matching<T extends ActorComponent<any>>(
    type: ComponentClass<T>
  ): IterableIterator<T> {
    for (const component of this) {
      if (component instanceof type) {
        yield component;
      }
    }
  }

  * [Symbol.iterator](): IterableIterator<HookedComponent> {
    for (const component of this.#all) {
      if (!lifecycleOf(component).removed) {
        yield component;
      }
    }
  }

  contain<T extends ActorComponent<any>>(
    name: string,
    create: () => T
  ): T | null {
    this.#containsErrors = true;
    const existing = new Set(this.#all);
    try {
      return create();
    }
    catch (error) {
      for (const component of this.#all.filter((added) => !existing.has(added))) {
        lifecycleOf(component).destroy();
      }
      this.#logStopped(name, error);

      return null;
    }
  }

  run<TOwner extends ActorComponent<any>, TArgs extends unknown[], TResult>(
    component: TOwner,
    callback: ComponentCallback<TOwner, TArgs, TResult> | null | undefined,
    ...args: TArgs
  ): TResult | undefined {
    if (!this.#containsErrors) {
      return callback?.apply(component, args);
    }

    try {
      return callback?.apply(component, args);
    }
    catch (error) {
      component.needUpdate = false;
      lifecycleOf(component).remove();
      this.#logStopped(component.constructor.name, error);

      return undefined;
    }
  }

  awake(): void {
    for (let i = 0; i < this.#all.length; i++) {
      this.awakeOne(this.#all[i]);
    }
    this.#awoken = true;
  }

  awakeOne(
    component: HookedComponent
  ): void {
    const lifecycle = lifecycleOf(component);
    if (lifecycle.live) {
      this.run(component, () => lifecycle.connect());
    }
    if (lifecycle.live) {
      this.run(component, component.awake);
    }
  }

  update(
    deltaTime: number,
    alpha: number
  ): void {
    if (this.#containsErrors) {
      this.#runUpdating((component) => {
        if (lifecycleOf(component).ready) {
          component.update?.(deltaTime, alpha);
        }
      });

      return;
    }

    for (const component of this.#updating) {
      if (lifecycleOf(component).ready) {
        component.update?.(deltaTime, alpha);
      }
    }
  }

  fixedUpdate(
    deltaTime: number,
    stepIndex: number
  ): void {
    if (this.#containsErrors) {
      this.#runUpdating((component) => lifecycleOf(component).fixedStep(deltaTime, stepIndex));

      return;
    }

    for (const component of this.#updating) {
      lifecycleOf(component).fixedStep(deltaTime, stepIndex);
    }
  }

  #runUpdating(
    step: (component: HookedComponent) => void
  ): void {
    for (const component of this.#updating) {
      this.run(component, step, component);
    }
  }

  #logStopped(
    component: string,
    error: unknown
  ): void {
    this.#actor.world.logger.child({
      namespace: "ecs.component"
    }).error("Component stopped by an error", {
      component,
      actor: this.#actor.name,
      error
    });
  }

  destroy(): void {
    for (const component of this.#all.toReversed()) {
      lifecycleOf(component).destroy();
    }
  }
}
