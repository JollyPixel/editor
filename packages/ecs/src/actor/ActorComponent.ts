// Import Third-party Dependencies
import type { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type {
  Actor,
  ActorStatus
} from "./Actor.ts";
import type {
  ComponentConstructor,
  ComponentOptionsArgs
} from "../components/types.ts";
import { randomPersistentId } from "../systems/generators/randomPersistentId.ts";
import type {
  WorldDefaultContext
} from "../systems/World.ts";
import type {
  Timer,
  TimerOptions
} from "../systems/Timers.ts";
import type {
  SignalConnectOptions,
  SignalConnection,
  SignalEvent
} from "./Signal.ts";
import type { Steppable } from "./Steppable.ts";
import type { LiveRef, RefTarget } from "./LiveRef.ts";
import {
  RefBinding,
  type BindingSetup
} from "./RefBinding.ts";

export interface ActorComponentOptions<
  TContext = WorldDefaultContext
> {
  actor: Actor<TContext>;
  typeName: string;
  needUpdate?: boolean;
}

export type OwnedResource = Disposable | { dispose(): void; };

export interface ComponentHooks {
  bind?(): void;
  awake?(): void;
  start?(): void;
  update?(
    deltaTime: number,
    alpha?: number
  ): void;
  fixedUpdate?(
    deltaTime: number,
    stepIndex?: number
  ): void;
}

export type HookedComponent = ActorComponent<any> & ComponentHooks;

export class ActorComponent<
  TContext = WorldDefaultContext
> {
  readonly id: number;
  readonly persistentId = randomPersistentId();
  actor: Actor<TContext>;
  typeName: string;

  #needUpdate = false;
  #status: ActorStatus = "alive";
  #teardowns: (() => void)[] = [];
  #timers = new Set<Timer>();
  #driven: readonly Steppable[] = [];

  constructor(
    options: ActorComponentOptions<TContext>
  ) {
    const { actors } = options.actor.world.sceneManager;
    this.actor = options.actor;
    this.typeName = options.typeName;
    this.id = actors.nextComponentId();

    actors.attachComponent(this);
    this.needUpdate = options.needUpdate ?? hasUpdateHook(this);
  }

  get needUpdate(): boolean {
    return this.#needUpdate;
  }

  set needUpdate(
    value: boolean
  ) {
    this.#needUpdate = value;
    this.actor.world.sceneManager.actors.requireUpdate(this);
  }

  get status(): ActorStatus {
    return this.#status;
  }

  get pendingForDestruction(): boolean {
    return this.#status !== "alive";
  }

  get live(): boolean {
    return !this.pendingForDestruction && !this.actor.pendingForDestruction;
  }

  prepareHooks(): boolean {
    return this.live;
  }

  get context(): TContext {
    return this.actor.world.context;
  }

  protected resolveAsset<TValue>(
    reference: AssetReference<TValue>
  ): TValue {
    return this.actor.world.assetCoordinator.get(reference);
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

  own<T extends OwnedResource>(
    resource: T
  ): T {
    this.addTeardown(() => {
      if (Symbol.dispose in resource) {
        resource[Symbol.dispose]();
      }
      else {
        resource.dispose();
      }
    });

    return resource;
  }

  ownComponent<T extends ComponentConstructor>(
    componentClass: T,
    ...args: ComponentOptionsArgs<T>
  ): InstanceType<T> {
    const component = this.actor.addComponentAndGet(componentClass, ...args);
    this.addTeardown(() => component.destroy());

    return component;
  }

  listen<T extends unknown[]>(
    signal: SignalEvent<T>,
    listener: (this: this, ...args: T) => void,
    options: SignalConnectOptions = {}
  ): SignalConnection {
    const connection = signal.connect(
      this.actor.components.whileLive(this, listener),
      options
    );
    this.addTeardown(() => connection.disconnect());

    return connection;
  }

  bindTo<T extends RefTarget>(
    ref: LiveRef<T>,
    setup: BindingSetup<T>
  ): void {
    if (this.pendingForDestruction) {
      return;
    }

    const { actors } = this.actor.world.sceneManager;
    const binding = new RefBinding(this, ref, setup);
    actors.addBinding(binding);
    this.addTeardown(() => {
      actors.removeBinding(binding);
      binding.release();
    });
  }

  listenTo<T extends RefTarget, TArgs extends unknown[]>(
    ref: LiveRef<T>,
    selectSignal: (target: T) => SignalEvent<TArgs>,
    listener: (this: this, ...args: TArgs) => void
  ): void {
    this.bindTo(ref, (target) => {
      const connection = selectSignal(target).connect(
        this.actor.components.whileLive(this, (...args) => {
          if (ref.current === target) {
            listener.apply(this, args);
          }
        })
      );

      return () => connection.disconnect();
    });
  }

  schedule(
    seconds: number,
    callback: () => void,
    options: TimerOptions = {}
  ): Timer {
    const run = this.actor.components.whileLive(this, () => callback());
    const timer = this.actor.world.timers.schedule(seconds, () => {
      if (!timer.active) {
        this.#timers.delete(timer);
      }
      run();
    }, options);
    this.#timers.add(timer);

    return timer;
  }

  drive<T extends Steppable>(
    steppable: T
  ): T {
    if (!this.pendingForDestruction) {
      if (!this.#driven.includes(steppable)) {
        this.#driven = [...this.#driven, steppable];
      }
      this.needUpdate = true;
    }

    return steppable;
  }

  fixedStep(
    this: HookedComponent,
    deltaTime: number,
    stepIndex: number
  ): void {
    for (const steppable of this.#driven) {
      if (!this.prepareHooks()) {
        return;
      }
      steppable.step(deltaTime);
    }
    if (this.prepareHooks()) {
      this.fixedUpdate?.(deltaTime, stepIndex);
    }
  }

  toString(): string {
    return `${this.typeName}:${this.id}-${this.persistentId}`;
  }

  markDestructionPending(): void {
    if (this.#status !== "alive") {
      return;
    }
    this.#status = "pending";

    this.actor.world.sceneManager.actors.destroyLater(this);
  }

  destroy(): void {
    if (this.#status === "destroyed") {
      return;
    }
    this.#status = "destroyed";
    const { components, world } = this.actor;
    world.sceneManager.actors.detachComponent(this);

    components.run(this, this.onDestroy);
    for (const timer of this.#timers) {
      timer.cancel();
    }
    this.#timers.clear();
    this.#driven = [];
    for (const teardown of this.#teardowns.splice(0).reverse()) {
      components.run(this, teardown);
    }

    this.needUpdate = false;
  }

  protected onDestroy(): void {
    return;
  }
}

function hasUpdateHook(
  component: HookedComponent
): boolean {
  return typeof component.update === "function" ||
    typeof component.fixedUpdate === "function";
}
