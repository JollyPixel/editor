// Import Internal Dependencies
import {
  type ActorStatus,
  actorInternals
} from "./Actor.ts";
import type { HookedComponent } from "./ActorComponent.ts";
import type {
  ActorComponents,
  ComponentCallback
} from "./ActorComponents.ts";
import type { LiveRef, RefTarget } from "./LiveRef.ts";
import {
  RefBinding,
  type BindingSetup
} from "./RefBinding.ts";
import type {
  SignalConnectOptions,
  SignalConnection,
  SignalEvent
} from "./Signal.ts";
import type { Steppable } from "./Steppable.ts";
import type {
  Timer,
  TimerOptions
} from "../systems/Timers.ts";

export interface ComponentWiring {
  connect(): void;
  meetRequirements(): boolean;
}

export class ComponentLifecycle {
  #component: HookedComponent;
  #onDestroy: () => void;
  #wiring: ComponentWiring | null = null;
  #status: ActorStatus = "alive";
  #teardowns: (() => void)[] = [];
  #timers = new Set<Timer>();
  #driven: readonly Steppable[] = [];

  constructor(
    component: HookedComponent,
    onDestroy: () => void
  ) {
    this.#component = component;
    this.#onDestroy = onDestroy;
  }

  get live(): boolean {
    return this.#status === "alive" && this.#component.actor.live;
  }

  get removed(): boolean {
    return this.#status !== "alive";
  }

  get ready(): boolean {
    return this.live && (this.#wiring?.meetRequirements() ?? true);
  }

  get #components(): ActorComponents {
    return actorInternals.components(this.#component.actor);
  }

  wire(
    wiring: ComponentWiring
  ): void {
    this.#wiring = wiring;
  }

  connect(): void {
    this.#wiring?.connect();
  }

  whileLive<TArgs extends unknown[]>(
    callback: ComponentCallback<any, TArgs>
  ): (...args: TArgs) => void {
    return (...args) => {
      if (this.live) {
        this.#components.run(this.#component, callback, ...args);
      }
    };
  }

  addTeardown(
    teardown: () => void
  ): void {
    if (this.#status === "destroyed") {
      teardown();
    }
    else {
      this.#teardowns.push(teardown);
    }
  }

  listen<TArgs extends unknown[]>(
    signal: SignalEvent<TArgs>,
    listener: ComponentCallback<any, TArgs>,
    options?: SignalConnectOptions
  ): SignalConnection {
    const connection = signal.connect(this.whileLive(listener), options);
    this.addTeardown(() => connection.disconnect());

    return connection;
  }

  listenTo<T extends RefTarget, TArgs extends unknown[]>(
    ref: LiveRef<T>,
    selectSignal: (target: T) => SignalEvent<TArgs>,
    listener: ComponentCallback<any, TArgs>
  ): void {
    const component = this.#component;
    this.bindTo(ref, (target) => {
      const connection = selectSignal(target).connect(
        this.whileLive((...args: TArgs) => {
          if (ref.current === target) {
            listener.apply(component, args);
          }
        })
      );

      return () => connection.disconnect();
    });
  }

  bindTo<T extends RefTarget>(
    ref: LiveRef<T>,
    setup: BindingSetup<T>
  ): void {
    if (this.removed) {
      return;
    }

    const { actors } = this.#component.actor.world.sceneManager;
    const binding = new RefBinding(this.#component, ref, setup);
    actors.addBinding(binding);
    this.addTeardown(() => {
      actors.removeBinding(binding);
      binding.release();
    });
  }

  schedule(
    seconds: number,
    callback: () => void,
    options: TimerOptions = {}
  ): Timer {
    const run = this.whileLive(() => callback());
    const timer = this.#component.actor.world.timers.schedule(seconds, () => {
      if (!timer.active) {
        this.#timers.delete(timer);
      }
      run();
    }, options);
    this.#timers.add(timer);

    return timer;
  }

  drive(
    steppable: Steppable
  ): void {
    if (this.removed) {
      return;
    }

    if (!this.#driven.includes(steppable)) {
      this.#driven = [...this.#driven, steppable];
    }
    this.#component.needUpdate = true;
  }

  fixedStep(
    deltaTime: number,
    stepIndex: number
  ): void {
    for (const steppable of this.#driven) {
      if (!this.ready) {
        return;
      }
      steppable.step(deltaTime);
    }
    if (this.ready) {
      this.#component.fixedUpdate?.(deltaTime, stepIndex);
    }
  }

  remove(): boolean {
    if (this.removed) {
      return false;
    }
    this.#status = "pending";

    const { world } = this.#component.actor;
    world.sceneManager.actors.destroyLater(this.#component);
    world.invalidate();

    return true;
  }

  destroy(): void {
    if (this.#status === "destroyed") {
      return;
    }
    this.#status = "destroyed";
    const component = this.#component;
    const components = this.#components;
    component.actor.world.sceneManager.actors.detachComponent(component);

    components.run(component, this.#onDestroy);
    for (const timer of this.#timers) {
      timer.cancel();
    }
    this.#timers.clear();
    this.#driven = [];
    for (const teardown of this.#teardowns.splice(0).reverse()) {
      components.run(component, teardown);
    }

    component.needUpdate = false;
  }
}
