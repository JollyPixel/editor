# ActorComponent

An [Actor](actor.md) has no logic or rendering of its own: each
`ActorComponent` attached to it adds one responsibility. ECS ships
[Behavior](../components/behavior.md), for custom scripting with lifecycle
hooks and decorators. Renderers, cameras, lights and audio components come
from a backend such as `@jolly-pixel/backend.three`.

## Attaching components

Components are added to an actor with `addComponent` or
`addComponentAndGet`:

```ts
const actor = new Actor(world, { name: "Player" });

actor.addComponent(PlayerBehavior, {
  speed: 0.5
});
```

A new component registers itself on the actor and is queued for `start()`.

## Lifecycle


| Hook | When it runs |
| ---- | ------------ |
| `awake()` | Once, when the scene starts or when the actor is added |
| `start()` | Once, on the first frame after the component is created, after its actor's `awake()` |
| `fixedUpdate(deltaTime, stepIndex)` | From the frame of `start()` on, every fixed step, at a constant rate (default 60 Hz). Use for physics and deterministic logic. `stepIndex` counts the steps within the current frame |
| `update(deltaTime, alpha)` | From the frame of `start()` on, every drawn frame, with the elapsed game time in seconds. `alpha` is how far the frame sits between the last fixed step and the next one, in `[0, 1)` |
| `destroy()` | When the actor or component is removed from the scene |

The `update` delta follows the loop time scale and is `0` while paused, when
no fixed step runs either. Read [`world.time`](../systems/world.md#time) for
wall-clock time.

A behavior marked [`@Requires`](../components/behavior.md#requires) starts and
updates only while its actor has the components it needs.

A component that defines `update()` or `fixedUpdate()` gets `needUpdate`.
Pass `needUpdate: false` to `super()` to start without updates:

```ts
super({ actor, typeName: "Sprite", needUpdate: false });
```

Setting the property later adds the component to the update loop
or removes it without destroying it. A component that has not started
yet joins the loop when it starts.

## Destruction

A component is `live` until it or its actor is
[pending destruction](actor.md#destruction). From then on it receives no
gameplay callback, even later in the same frame: no hook, driven step,
[timer](#timers), [`listen`](#listen) callback or
[`@InputListener`](../components/behavior.md#inputlistener) method. One removed
before its `awake()` never awakes nor starts. Its destruction still runs.

```ts
if (!this.target?.live) {
  this.target = null;
}
```

`status` and `pendingForDestruction` describe the component alone: they do not
change when only its actor is pending.

`destroy()` runs once; later calls do nothing. It calls the
protected `onDestroy()` hook, then every teardown registered with
`addTeardown()` in reverse order, then removes the component from
its actor and from the start queue. Override `onDestroy()` rather
than `destroy()` so the bookkeeping cannot be skipped:

```ts
class Spinner extends ActorComponent {
  awake() {
    const onResize = () => this.fit();
    this.actor.world.renderer.on("resize", onResize);
    this.addTeardown(() => this.actor.world.renderer.off("resize", onResize));
  }

  protected override onDestroy(): void {
    this.mesh.geometry.dispose();
  }
}
```

To destroy a component during gameplay, prefer
`actor.removeComponent(component)`, which defers the destruction to
the end of the frame.

A teardown added after the destruction runs at once, so a resource that arrives
after an `await` is still released.

## Owning resources and components

`own(resource)` disposes a resource when the component is destroyed, and returns
it. It takes a `Disposable` or any object with a `dispose()` method, such as a
three.js geometry or material. Resources and teardowns run in the reverse order
they were added.

`ownComponent(ComponentClass, options?)` adds a component to the actor and
destroys that exact one with its owner. Without it, a component added in
`awake()` outlives the behavior that added it.

```ts
class Flock extends Behavior {
  awake() {
    this.ownComponent(OrbitFlyCamera);

    const geometry = this.own(new THREE.BoxGeometry());
    const batch = this.own(new THREE.InstancedMesh(geometry, this.material, 100));
    this.actor.node.object3D.add(batch);
    this.addTeardown(() => batch.removeFromParent());
  }
}
```

- Own only what the component created: a shared material stays with its owner.
- `own` calls `dispose()` and nothing else. Detach the object with a teardown.
- Removing an owned component earlier is fine: it is not destroyed twice. It
  keeps updating until the end of the frame its owner is removed in.

## Timers

`schedule(seconds, callback, options?)` calls `callback` once the
delay has passed in game time, so the timer follows the loop time
scale and waits while paused. Pass `{ repeat: true }` to call it
every `seconds` instead. A repeating timer that falls behind fires
once and catches up on the next interval, never in a burst.

```ts
class Spawner extends Behavior {
  awake() {
    this.schedule(2, () => this.spawn(), { repeat: true });
  }
}
```

The returned `Timer` has `cancel()` and an `active` getter. Timers of
a component stop when it is destroyed, and skip their callback once it is no
longer [live](#destruction). They run on `world.timers`, described
in [World](../systems/world.md#timers).

## Driving objects

`drive(steppable)` calls `steppable.step(deltaTime)` on every fixed step, once
the component has started, and returns the object. A [Tween](../motion/tween.md)
is one; any object with that method works:

```ts
interface Steppable {
  step(deltaTime: number): void;
}

class Cooldown implements Steppable {
  remaining = 0;

  step(deltaTime: number) {
    this.remaining = Math.max(0, this.remaining - deltaTime);
  }
}

class Turret extends Behavior {
  readonly cooldown = this.drive(new Cooldown());
}
```

- On each step, they run in the order they were added, just before the
  `fixedUpdate()` of their component.
- `drive()` sets `needUpdate` to `true`. Driven objects pause while it is
  `false` or the actor is inactive.
- They stay driven until the component is removed or destroyed, so keep one
  object and reuse it rather than driving a new one each time. Driving the same
  object twice has no effect.

## Listen

`listen(signal, listener, options?)` connects `listener` to a
[signal](../components/signal.md) with `this` bound to the component. It stops
calling it once the component is no longer [live](#destruction), and
disconnects it when the component is destroyed. A plain `signal.connect()`
keeps calling a destroyed component.

```ts
class Door extends Behavior {
  @SceneActorComponent(Lever)
  lever: Lever;

  awake() {
    this.listen(this.lever.pulled, this.open);
  }

  open(force: number) {
    // …
  }
}
```

When the emitter may be removed or replaced, use
[`listenTo`](live-ref.md#reacting-to-a-new-target) with a live reference.

## API

```ts
interface ActorComponent {
  /** Numeric identifier, counted from 0 in each world. */
  readonly id: number;
  /** Persistent random hex identifier (16 characters). */
  readonly persistentId: string;
  actor: Actor;
  typeName: string;

  /**
   * When true, the component receives update() and fixedUpdate()
   * calls and steps its driven objects. Automatically set when the
   * component defines either method or calls drive(). Set to false
   * to pause updates without destroying.
   */
  needUpdate: boolean;

  /** Shortcut to `actor.world.context`. */
  get context(): TContext;

  /** Returns a prepared asset value synchronously. */
  protected resolveAsset<TValue>(
    reference: AssetReference<TValue>
  ): TValue;

  /** "alive", then "pending" once removal is queued, then "destroyed". */
  readonly status: ActorStatus;
  /** True while pending and once destroyed. */
  readonly pendingForDestruction: boolean;
  /** False once the component or its actor is pending or destroyed. */
  readonly live: boolean;
  /**
   * Called by the world before start(), update() and fixedUpdate(): refreshes
   * the fields @Requires guarantees. False when the hook must not run, because
   * the component is not live or misses a requirement.
   */
  prepareHooks(): boolean;

  /** Queues the component for removal at the end of the frame. */
  markDestructionPending(): void;

  /** Returns `"$typeName:$id-$persistentId"`. */
  toString(): string;

  /** Runs `teardown` when the component is destroyed, or now if it already is. */
  addTeardown(teardown: () => void): void;

  /** Disposes `resource` when the component is destroyed, and returns it. */
  own<T extends Disposable | { dispose(): void; }>(resource: T): T;

  /** Adds a component to the actor and destroys it with this one. */
  ownComponent<T extends ComponentConstructor>(
    componentClass: T,
    options?: ConstructorParameters<T>[1]
  ): InstanceType<T>;

  /** Connects `listener` until the component is destroyed. */
  listen<T extends unknown[]>(
    signal: SignalEvent<T>,
    listener: (this: this, ...args: T) => void,
    options?: SignalConnectOptions
  ): SignalConnection;

  /** Runs `setup` for each target `ref` finds, see Live references. */
  bindTo<T extends Actor | ActorComponent>(
    ref: LiveRef<T>,
    setup: (target: T) => (() => void) | void
  ): void;

  /** Listens to a signal of the current target of `ref`. */
  listenTo<T extends Actor | ActorComponent, TArgs extends unknown[]>(
    ref: LiveRef<T>,
    selectSignal: (target: T) => SignalEvent<TArgs>,
    listener: (this: this, ...args: TArgs) => void
  ): void;

  /** Calls `callback` after `seconds` of game time. */
  schedule(
    seconds: number,
    callback: () => void,
    options?: { repeat?: boolean; }
  ): Timer;

  /** Steps `steppable` on every fixed step, and returns it. */
  drive<T extends Steppable>(steppable: T): T;

  /** Steps the driven objects, then calls fixedUpdate(). The world calls it. */
  fixedStep(deltaTime: number, stepIndex: number): void;

  /** Remove the component from its actor. Idempotent. */
  destroy(): void;

  /** Override for component-specific cleanup. */
  protected onDestroy(): void;
}
```

## Declaring component assets

A component can expose one public static group and use the same references in
its lifecycle:

```ts
class PlayerBehavior extends ActorComponent {
  static readonly assets = {
    model: new AssetReference("model.player", AssetTypes.model)
  } satisfies AssetReferenceGroup;

  override awake(): void {
    const model = this.resolveAsset(PlayerBehavior.assets.model);
  }
}
```

Pass the group to the owning scene with `assets: [PlayerBehavior.assets]`,
so the lifecycle methods stay synchronous.

## Accessing game context

`context` is a shortcut to `actor.world.context`:

```ts
class PlayerBehavior extends Behavior {
  update() {
    const { score } = this.context;
  }
}
```

## See also

- [Behavior](../components/behavior.md)
- [Live references](live-ref.md)
- [Signal](../components/signal.md)
- [Tween](../motion/tween.md)
