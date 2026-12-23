// Import Internal Dependencies
import type {
  InputDevices,
  Vector2Like,
  Vector3Like
} from "../types.ts";
import type { Axis } from "./Axis.ts";
import { UnknownAxisError } from "./errors/index.ts";

export type AxisDefinition<
  TName extends string
> = Record<TName, Axis>;

interface AxisState {
  axis: Axis;
  value: number;
}

export class AxisMap<
  TName extends string = string
> {
  enabled = true;

  #axes: Map<TName, AxisState>;
  #states: AxisState[];

  constructor(
    definition: AxisDefinition<TName>
  ) {
    this.#states = [];
    this.#axes = new Map();

    const entries = Object.entries<Axis>(
      definition
    ) as [TName, Axis][];
    for (const [name, axis] of entries) {
      const state = {
        axis,
        value: 0
      };
      this.#states.push(state);
      this.#axes.set(name, state);
    }
  }

  get names(): Iterable<TName> {
    return this.#axes.keys();
  }

  update(
    input: InputDevices
  ): void {
    for (const state of this.#states) {
      state.value = this.enabled ? state.axis.sample(input) : 0;
    }
  }

  value(
    name: TName
  ): number {
    const state = this.#axes.get(name);
    if (state === undefined) {
      throw new UnknownAxisError(name);
    }

    return state.value;
  }

  vector2<T extends Vector2Like>(
    x: TName,
    y: TName,
    target: T
  ): T {
    target.x = this.value(x);
    target.y = this.value(y);

    return target;
  }

  vector3<T extends Vector3Like>(
    x: TName,
    y: TName,
    z: TName,
    target: T
  ): T {
    target.x = this.value(x);
    target.y = this.value(y);
    target.z = this.value(z);

    return target;
  }

  reset(): void {
    for (const state of this.#states) {
      state.axis.resetSources();
      state.value = 0;
    }
  }
}
