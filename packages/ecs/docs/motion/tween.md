# Tween

A `Tween` moves a value between 0 and 1 over time, through an
[Easing](../components/behavior.md#sceneproperty), and hands it to `apply`. A
component runs it with [`drive`](../actor/actor-component.md#driving-objects).

```ts
import { Behavior, Easing, SceneProperty, Tween } from "@jolly-pixel/ecs";

export class MovingPlatform extends Behavior {
  @SceneProperty({ type: "number" })
  distance = 9;

  @SceneProperty({ type: "Easing" })
  easing = Easing.from({ type: "sine", direction: "inOut" });

  start() {
    const { local } = this.actor.transform;
    const origin = local.position.x;

    const travel = new Tween({
      duration: 4,
      easing: this.easing,
      apply: (value) => {
        local.position = {
          ...local.position,
          x: origin + (this.distance * value)
        };
      }
    });
    this.drive(travel).pingPong({ hold: 1 });
  }
}
```

Create the tween in `awake()` or `start()`: a field initializer runs before the
scene sets the `@SceneProperty` values.

A door turns back from wherever it is:

```ts
export class Door extends Behavior {
  swing: Tween;

  awake() {
    const { local } = this.actor.transform;
    this.swing = this.drive(new Tween({
      duration: 0.8,
      easing: Easing.create("cubic"),
      apply: (value) => {
        local.eulerAngles = { x: 0, y: value * Math.PI / 2, z: 0 };
      }
    }));
  }

  open() {
    this.swing.forward();
  }

  close() {
    this.swing.backward();
  }
}
```

## `new Tween(options)`

```ts
interface TweenOptions {
  duration: number; // seconds from 0 to 1
  easing?: Easing; // default Easing.linear
  apply: (value: number) => void;
}
```

A new tween rests at progress 0 and has not called `apply` yet. Throws a
`RangeError` when `duration` is not a finite number above 0.

`apply` receives the eased progress, only when the progress changes. `back` and
`elastic` easings go outside `[0, 1]`.

## Playing

```ts
forward(): this;
backward(): this;
loop(): this;
pingPong(options?: { hold?: number; }): this;
stop(): this;
```

Each starts from the current progress and replaces the previous motion.

- `forward` goes to 1 and `backward` to 0. At the end already, they stop
  without emitting `finished`.
- `loop` goes to 1, jumps back to 0 and repeats.
- `pingPong` goes to 1, back to 0 and repeats. It waits `hold` seconds, 0 by
  default, at each end before leaving it. Throws a `RangeError` when `hold` is
  negative or not finite.
- `stop` keeps the current progress.

Going backward plays the same curve in reverse, so changing direction midway
never jumps.

## `tween.progress`

```ts
progress: number;
```

Progress before easing, in `[0, 1]`. Setting it clamps the value, stops the
motion and calls `apply` if the progress changed. Replay a tween from the start
with:

```ts
tween.progress = 0;
tween.forward();
```

## `tween.finished`

```ts
readonly finished: SignalEvent;
```

A [signal](../components/signal.md) emitted when `forward` or `backward` reaches
its end, after `apply`, unless `apply` sent the tween elsewhere. `loop`,
`pingPong` and `stop` never emit it.

## `tween.step(deltaTime)`

```ts
step(deltaTime: number): void;
```

Advances the motion by `deltaTime` seconds. `drive` calls it on fixed steps. To
follow drawn frames instead, call it from `update(deltaTime)`.
