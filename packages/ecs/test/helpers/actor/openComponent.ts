// Import Third-party Dependencies
import type { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  type Actor,
  ActorComponent,
  type BindingSetup,
  type LiveRef,
  type RefTarget,
  type SignalConnection,
  type SignalEvent,
  type Steppable
} from "../../../src/actor/index.ts";
import type {
  Timer,
  TimerOptions
} from "../../../src/systems/Timers.ts";

export interface OpenComponentOptions {
  typeName?: string;
}

export class OpenComponent extends ActorComponent {
  constructor(
    actor: Actor,
    options: OpenComponentOptions = {}
  ) {
    const { typeName = "OpenComponent" } = options;
    super({ actor, typeName });
  }

  override resolveAsset<TValue>(
    reference: AssetReference<TValue>
  ): TValue {
    return super.resolveAsset(reference);
  }

  override schedule(
    seconds: number,
    callback: () => void,
    options?: TimerOptions
  ): Timer {
    return super.schedule(seconds, callback, options);
  }

  override drive<T extends Steppable>(
    steppable: T
  ): T {
    return super.drive(steppable);
  }

  override bindTo<T extends RefTarget>(
    ref: LiveRef<T>,
    setup: BindingSetup<T>
  ): void {
    super.bindTo(ref, setup);
  }

  listenToSignal<TArgs extends unknown[]>(
    signal: SignalEvent<TArgs>,
    listener: (this: this, ...args: TArgs) => void
  ): SignalConnection {
    return this.listen(signal, listener);
  }
}
