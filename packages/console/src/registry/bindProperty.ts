// Import Third-party Dependencies
import type { WritableKey } from "@jolly-pixel/utils";

export interface PropertyBinding<TValue> {
  get(): TValue;
  set(value: TValue): void;
}

export function bindProperty<
  TTarget extends object,
  TKey extends WritableKey<TTarget>
>(
  target: TTarget,
  key: TKey
): PropertyBinding<TTarget[TKey]> {
  return {
    get: () => target[key],
    set: (value) => {
      target[key] = value;
    }
  };
}
