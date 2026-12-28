// Import Internal Dependencies
import type { Actor } from "./Actor.ts";

export function* liveAncestors<TContext>(
  actor: Actor<TContext>
): IterableIterator<Actor<TContext>> {
  let ancestor = actor.parent;
  while (ancestor !== null) {
    if (!ancestor.pendingForDestruction) {
      yield ancestor;
    }
    ancestor = ancestor.parent;
  }
}
