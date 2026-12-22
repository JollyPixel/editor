// Import Third-party Dependencies
import {
  clamp,
  Easing
} from "@jolly-pixel/math";

// Import Internal Dependencies
import { SignalEvent } from "../actor/Signal.ts";
import type { Steppable } from "../actor/Steppable.ts";

export interface TweenOptions {
  duration: number;
  easing?: Easing;
  apply: (value: number) => void;
}

export interface TweenPingPongOptions {
  hold?: number;
}

type TweenMotion = (deltaTime: number) => void;

export class Tween implements Steppable {
  readonly finished = new SignalEvent();

  #duration: number;
  #easing: Easing;
  #apply: (value: number) => void;
  #progress = 0;
  #motion: TweenMotion | null = null;

  constructor(
    options: TweenOptions
  ) {
    const { duration, easing = Easing.linear, apply } = options;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new RangeError(
        `Tween duration must be a positive number of seconds, got ${duration}.`
      );
    }

    this.#duration = duration;
    this.#easing = easing;
    this.#apply = apply;
  }

  get progress(): number {
    return this.#progress;
  }

  set progress(
    value: number
  ) {
    this.stop();
    this.#place(clamp(value, 0, 1));
  }

  forward(): this {
    return this.#travelTo(1);
  }

  backward(): this {
    return this.#travelTo(0);
  }

  loop(): this {
    this.#motion = (deltaTime) => this.#place(
      (this.#progress + (deltaTime / this.#duration)) % 1
    );

    return this;
  }

  pingPong(
    options: TweenPingPongOptions = {}
  ): this {
    const { hold = 0 } = options;
    if (!Number.isFinite(hold) || hold < 0) {
      throw new RangeError(
        `Tween hold must be zero or a positive number of seconds, got ${hold}.`
      );
    }

    const duration = this.#duration;
    const leg = hold + duration;
    let elapsed = this.#progress === 0 ? 0 : hold + (this.#progress * duration);
    this.#motion = (deltaTime) => {
      elapsed = (elapsed + deltaTime) % (2 * leg);
      const travelled = clamp(((elapsed % leg) - hold) / duration, 0, 1);
      this.#place(elapsed < leg ? travelled : 1 - travelled);
    };

    return this;
  }

  stop(): this {
    this.#motion = null;

    return this;
  }

  step(
    deltaTime: number
  ): void {
    this.#motion?.(deltaTime);
  }

  #travelTo(
    target: 0 | 1
  ): this {
    if (this.#progress === target) {
      return this.stop();
    }

    const direction = target === 1 ? 1 : -1;
    this.#motion = (deltaTime) => {
      const progress = clamp(
        this.#progress + ((direction * deltaTime) / this.#duration),
        0,
        1
      );
      if (progress !== target) {
        this.#place(progress);

        return;
      }

      this.stop();
      this.#place(target);
      if (this.#motion === null && this.#progress === target) {
        this.finished.emit();
      }
    };

    return this;
  }

  #place(
    progress: number
  ): void {
    if (progress !== this.#progress) {
      this.#progress = progress;
      this.#apply(this.#easing.evaluate(progress));
    }
  }
}
