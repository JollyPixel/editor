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
world.createActor("Player")
  .addComponent(ModelRenderer, { asset: KnightModel })
  .addComponent(PlayerBehavior, { properties: { speed: 0.5 } });
```

## Lifecycle

| Hook | When it runs |
| ---- | ------------ |
| `awake()` | Once. For a new actor, when the scene starts or at the next frame. For a component added to an awake actor, at once |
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
or removes it without destroying it.

## Destruction

A component is `live` until it or its actor is
[pending destruction](actor.md#destruction). From then on nothing calls it
except its destruction: no hook, driven step, timer, input listener or
[`listen`](#listen) callback.

```ts
if (!this.target?.live) {
  this.target = null;
}
```

To destroy a component, call `actor.removeComponent(component)`: it is destroyed
at the end of the frame. To clean up, override `onDestroy()` or register a
teardown. `onDestroy()` runs first, then the teardowns in reverse order.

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

A teardown added after the destruction runs at once, so a resource that arrives
after an `await` is still released.

## Owning resources and components

`own(resource)` disposes a resource when the component is destroyed, and returns
it. It takes a `Disposable` or any object with a `dispose()` method, such as a
three.js geometry or material.

`ownComponent(ComponentClass, options?)` adds a component to the actor and
destroys that exact one with its owner. Without it, a component added in
`awake()` outlives the behavior that added it.

```ts
class Flock extends Behavior {
  awake() {
    this.ownComponent(OrbitFlyControls);

    const geometry = this.own(new THREE.BoxGeometry());
    const batch = this.own(new THREE.InstancedMesh(geometry, this.material, 100));
    this.actor.node.object3D.add(batch);
    this.addTeardown(() => batch.removeFromParent());
  }
}
```

- Own only what the component created: a shared material stays with its owner.
- `own` calls `dispose()` and nothing else. Detach the object with a teardown.
- An owned component can be removed earlier.

## Timers

`schedule(seconds, callback, options?)` calls `callback` once the
delay has passed in game time, so the timer follows the loop time
scale and waits while paused. Pass `{ repeat: true }` to call it
every `seconds` instead. A repeating timer fires at most once per frame.

```ts
class Spawner extends Behavior {
  awake() {
    this.schedule(2, () => this.spawn(), { repeat: true });
  }
}
```

The returned `Timer` has `cancel()` and an `active` getter. It stops with the
component.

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

- They run just before the `fixedUpdate()` of their component, in the order
  they were added.
- They pause while `needUpdate` is `false` or the actor is inactive.
- They stay driven until the component is removed. Keep one object and reuse it
  rather than driving a new one each time.

## Listen

`listen(signal, listener, options?)` connects `listener` to a
[signal](../components/signal.md) with `this` bound to the component, and
disconnects it with the component. A plain `signal.connect()` keeps calling a
destroyed component.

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

[Live references](live-ref.md#api) documents `bindTo` and `listenTo`.

```ts
interface ActorComponent {
  /** Numeric identifier, counted from 0 in each world. */
  readonly id: number;
  /** Persistent random hex identifier (16 characters). */
  readonly persistentId: string;
  actor: Actor;
  typeName: string;

  /** Set to false to pause updates without destroying. */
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

  /** Calls `callback` after `seconds` of game time. */
  schedule(
    seconds: number,
    callback: () => void,
    options?: { repeat?: boolean; }
  ): Timer;

  /** Steps `steppable` on every fixed step, and returns it. */
  drive<T extends Steppable>(steppable: T): T;

  /** Destroys the component at once. Prefer actor.removeComponent(). */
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
