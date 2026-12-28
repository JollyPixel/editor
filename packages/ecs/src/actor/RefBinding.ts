// Import Internal Dependencies
import type { ActorComponent } from "./ActorComponent.ts";
import type { LiveRef, RefTarget } from "./LiveRef.ts";

export type BindingCleanup = () => void;

export type BindingSetup<T extends RefTarget> = (
  target: T
) => BindingCleanup | void;

export class RefBinding<T extends RefTarget> {
  #observer: ActorComponent<any>;
  #ref: LiveRef<T>;
  #setup: BindingSetup<T>;
  #target: T | null = null;
  #cleanup: BindingCleanup | null = null;

  constructor(
    observer: ActorComponent<any>,
    ref: LiveRef<T>,
    setup: BindingSetup<T>
  ) {
    this.#observer = observer;
    this.#ref = ref;
    this.#setup = setup;
  }

  sync(): void {
    this.releaseStale();

    const { started } = this.#ref;
    if (
      started === null ||
      started === this.#target ||
      !this.#observer.live
    ) {
      return;
    }

    this.#target = started;
    const cleanup = this.#setup(started) ?? null;
    if (this.#target === started) {
      this.#cleanup = cleanup;
    }
    else {
      cleanup?.();
    }
  }

  releaseStale(): void {
    if (this.#target !== null && this.#ref.current !== this.#target) {
      this.release();
    }
  }

  release(): void {
    const cleanup = this.#cleanup;
    this.#target = null;
    this.#cleanup = null;
    cleanup?.();
  }
}
