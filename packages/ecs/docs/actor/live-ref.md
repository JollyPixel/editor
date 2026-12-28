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

`actor.componentRef(type, options?)` takes a class or a type name, and infers the
component like [`findComponent`](actor.md#retrieving-components). `scope` tells where to look:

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

## Reacting to a new target

`component.bindTo(ref, setup)` runs `setup` with the target each time the
reference finds a new one, and the cleanup it returns when that target goes:

```ts
export class OrbitCamera extends Behavior {
  readonly player = this.actor.componentRef(Player, {
    scope: "scene",
    actor: "Player"
  });

  start() {
    this.bindTo(this.player, (player) => {
      this.resetCamera();
      player.outline.show();

      return () => player.outline.hide();
    });
    this.listenTo(this.player, (player) => player.respawned, this.resetCamera);
  }
}
```

- `setup` runs at the start of a frame, once the target has started: after the
  `start()` hooks and before the first `fixedUpdate()` and `update()`. Called
  from `start()`, it binds in the same frame.
- The cleanup runs once per `setup`, always before the next one: when the target
  is removed or no longer matches, at the end of the frame at the latest, or
  when the component is destroyed. A target removed by the usual
  `removeComponent()` or `markDestructionPending()` is not destroyed yet; one
  removed by `destroy()` or a scene change is.
- A target or component that is inactive stays bound.

`listenTo(ref, selectSignal, listener)` listens to a
[signal](../components/signal.md) of the current target, with `this` bound to the
component. It goes quiet as soon as `ref` stops matching the target, or the
component is no longer [live](actor-component.md#destruction). It hears nothing
emitted before it was bound: use `bindTo` to start from the target's state.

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

`started` is `current` once its `start()` ran, or its `awake()` for an actor, and
`null` until then.

## API

```ts
type ActorSearchScope = "descendants" | "ancestors" | "scene";

interface LiveRef<T extends Actor | ActorComponent> {
  readonly current: T | null;
  readonly started: T | null;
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

interface ActorComponent {
  bindTo<T extends Actor | ActorComponent>(
    ref: LiveRef<T>,
    setup: (target: T) => (() => void) | void
  ): void;

  listenTo<T extends Actor | ActorComponent, TArgs extends unknown[]>(
    ref: LiveRef<T>,
    selectSignal: (target: T) => SignalEvent<TArgs>,
    listener: (this: this, ...args: TArgs) => void
  ): void;
}
```

## See also

- [Actor](actor.md)
- [ActorTree](actor-tree.md)
- [Behavior](../components/behavior.md)
