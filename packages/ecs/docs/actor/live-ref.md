# Live references

A live reference looks up a component or an actor each time it is read, so it
never holds one that was removed, and finds one that was added later. Its
`current` is the match, or `null`:

```ts
export class Player extends Behavior {
  readonly rigidBody = this.actor.componentRef(RigidBody);

  fixedUpdate(deltaTime: number) {
    const rigid = this.rigidBody.current;
    if (rigid === null) {
      return;
    }

    this.move(rigid.body, deltaTime);
  }
}
```

Creating a reference looks nothing up, so it can sit in a field initializer.

## Component references

`actor.componentRef(type, options?)` takes a class or a type name, like
[`findComponent`](actor.md#retrieving-components). `scope` tells where to look:

- `"self"`, the default: the actor itself.
- `"descendants"`: the actors below it, depth-first.
- `"ancestors"`: the actors above it, nearest first.
- `"scene"`: every actor of the scene, depth-first.

```ts
this.actor.componentRef(ModelRenderer, { scope: "descendants" });
this.actor.componentRef(Inventory, { scope: "ancestors" });
this.actor.componentRef(Player, { scope: "scene", actor: "Player" });
```

Outside `"self"`, `actor` keeps only the actors of that name. It reads globs and
paths like [`findActors`](actor-tree.md),
paths starting from the actor for `"descendants"` and from the root actors for
`"scene"`. `"ancestors"` reads globs but no path. When several actors match, the
first one that has the component wins.

## Actor references

`actor.actorRef(name, options?)` follows the first actor of that name, glob or
path. Its `scope` is `"scene"` by default, or `"descendants"` or `"ancestors"`.

```ts
readonly target = this.actor.actorRef("Player");
```

## Following one actor

A search may move on to another actor of the same name. To stay on one actor,
create the reference from it. It then reads `null` once that actor is removed:

```ts
const body = target.componentRef(RigidBody);
```

## What `current` guarantees

- The match and its actor are not pending destruction. It may be inactive, or
  not started yet.
- It holds at the moment of the read. Read `current` again after an `await`, an
  emitted signal or a call that may change the scene.
- A reference searches again only after an actor or a component was added,
  removed, renamed or moved somewhere in the world, and remembers that nothing
  matched too.
- An exact name that a single actor has is found without walking the scene. In
  the `"scene"` and `"descendants"` scopes, a glob, a path, a shared name or no
  name walks the actors: name the actor when a game spawns some every frame.

## API

```ts
type ActorSearchScope = "descendants" | "ancestors" | "scene";

interface LiveRef<T> {
  readonly current: T | null;
}
type ComponentRef<T extends ActorComponent = ActorComponent> = LiveRef<T>;
type ActorRef = LiveRef<Actor>;

interface Actor {
  componentRef<T extends ActorComponent>(
    typeNameOrClass: string | ComponentClass<T>,
    options?:
      | { scope?: "self"; }
      | { scope: ActorSearchScope; actor?: string; }
  ): ComponentRef<T>;

  actorRef(
    pattern: string,
    options?: { scope?: ActorSearchScope; }
  ): ActorRef;
}
```

## See also

- [Actor](actor.md)
- [ActorTree](actor-tree.md)
- [Behavior](../components/behavior.md)
