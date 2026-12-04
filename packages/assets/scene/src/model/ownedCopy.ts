// Import Internal Dependencies
import type { DeepReadonly } from "./types.ts";

export function ownedCopy<T>(
  view: DeepReadonly<NoInfer<T>>
): T {
  return structuredClone(view) as T;
}
