// Import Third-party Dependencies
import type { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { Actor } from "./Actor.ts";
import { ComponentLifecycle } from "./ComponentLifecycle.ts";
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
import { LiveRef, type RefTarget } from "./LiveRef.ts";
import type { BindingSetup } from "./RefBinding.ts";

export interface ActorComponentOptions<
  TContext = WorldDefaultContext
> {
  actor: Actor<TContext>;
  typeName: string;
  needUpdate?: boolean;
}

export type OwnedResource =
  | ActorComponent<any>
  | Disposable
  | { dispose(): void; };

export interface ComponentHooks {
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

type ListenToSignalArgs = [
  signal: SignalEvent<any[]>,
  listener: (...args: any[]) => void,
  options?: SignalConnectOptions
];

type ListenToRefArgs = [
  ref: LiveRef<any>,
  selectSignal: (target: any) => SignalEvent<any[]>,
  listener: (...args: any[]) => void
];

let lifecycleOf: (
  component: ActorComponent<any>
) => ComponentLifecycle;

export class ActorComponent<
  TContext = WorldDefaultContext
> {
  static {
    lifecycleOf = (component) => component.#lifecycle;
  }

  readonly id: number;
  readonly persistentId = randomPersistentId();
  readonly actor: Actor<TContext>;
  readonly typeName: string;

  #lifecycle = new ComponentLifecycle(this, () => this.onDestroy());
  #needUpdate = false;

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

  get live(): boolean {
    return this.#lifecycle.live;
  }

  protected get context(): TContext {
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
    this.#lifecycle.addTeardown(teardown);
  }

  own<T extends OwnedResource>(
    resource: T
  ): T {
    this.#lifecycle.addTeardown(() => {
      if (resource instanceof ActorComponent) {
        resource.#lifecycle.destroy();
      }
      else if (Symbol.dispose in resource) {
        resource[Symbol.dispose]();
      }
      else {
        resource.dispose();
      }
    });

    return resource;
  }

  protected listen<TArgs extends unknown[]>(
    signal: SignalEvent<TArgs>,
    listener: (this: this, ...args: TArgs) => void,
    options?: SignalConnectOptions
  ): SignalConnection;
  protected listen<T extends RefTarget, TArgs extends unknown[]>(
    ref: LiveRef<T>,
    selectSignal: (target: T) => SignalEvent<TArgs>,
    listener: (this: this, ...args: TArgs) => void
  ): void;
  protected listen(
    ...args: ListenToSignalArgs | ListenToRefArgs
  ): SignalConnection | void {
    return listensToRef(args) ?
      this.#lifecycle.listenTo(...args) :
      this.#lifecycle.listen(...args);
  }

  protected bindTo<T extends RefTarget>(
    ref: LiveRef<T>,
    setup: BindingSetup<T>
  ): void {
    this.#lifecycle.bindTo(ref, setup);
  }

  protected schedule(
    seconds: number,
    callback: () => void,
    options?: TimerOptions
  ): Timer {
    return this.#lifecycle.schedule(seconds, callback, options);
  }

  protected drive<T extends Steppable>(
    steppable: T
  ): T {
    this.#lifecycle.drive(steppable);

    return steppable;
  }

  toString(): string {
    return `${this.typeName}:${this.id}-${this.persistentId}`;
  }

  protected onDestroy(): void {
    return;
  }
}

function listensToRef(
  args: ListenToSignalArgs | ListenToRefArgs
): args is ListenToRefArgs {
  return args[0] instanceof LiveRef;
}

function hasUpdateHook(
  component: HookedComponent
): boolean {
  return typeof component.update === "function" ||
    typeof component.fixedUpdate === "function";
}

export { lifecycleOf };
