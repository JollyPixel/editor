# Signal

Inspired by [Godot's signals](https://docs.godotengine.org/en/stable/getting_started/step_by_step/signals.html),
signals are a lightweight pub/sub mechanism for communication
between [behaviors](../components/behavior.md). A signal is named in the past
tense after what happened: `clicked`, `entered`, `damaged`.

## Declaring a signal

```ts
import {
  Behavior,
  SignalEvent
} from "@jolly-pixel/ecs";

export class PlayerBehavior extends Behavior {
  readonly punched = new SignalEvent();

  update() {
    if (this.actor.world.input.mouse.isDown("left")) {
      this.punched.emit();
    }
  }
}
```

## Listening to a signal

`connect` returns a connection whose `disconnect()` removes that listener:

```ts
const player = actor.findComponent(PlayerBehavior)!;

const connection = player.punched.connect(() => {
  console.log("Player punched!");
});
connection.disconnect();
```

A component listens with [`listen`](../actor/actor-component.md#listen), which
binds `this` and disconnects with the component:

```ts
export class Scoreboard extends Behavior {
  @SceneActorComponent(PlayerBehavior)
  player: PlayerBehavior;

  score = 0;

  awake() {
    this.listen(this.player.punched, this.onPunch);
  }

  onPunch() {
    this.score++;
  }
}
```

`next()` resolves with the arguments of the following emit:

```ts
const [amount, source] = await health.damaged.next();
```

## SignalEvent API

```ts
interface SignalEvent<T extends unknown[] = []> {
  // Notify all connected listeners
  emit(...args: T): void;

  // Subscribe a listener
  connect(
    listener: SignalListener<T>,
    options?: SignalConnectOptions
  ): SignalConnection;

  // Resolve with the arguments of the next emit
  next(): Promise<T>;

  // Remove all listeners
  clear(): void;
}

interface SignalConnectOptions {
  once?: boolean; // disconnect before the first call, default false
}

interface SignalConnection {
  disconnect(): void;
}

type SignalListener<T extends unknown[]> = (...args: T) => void;
```

`emit()` calls the listeners connected when it starts. A listener
connected or disconnected during an emit takes effect on the next one. A
listener that throws stops the emit.

## Typed signals

`SignalEvent` accepts a generic tuple to type the emitted arguments:

```ts
readonly damaged = new SignalEvent<[amount: number, source: string]>();

// Emit with typed arguments
this.damaged.emit(10, "fireball");

// Listener receives typed parameters
health.damaged.connect((amount, source) => {
  console.log(`Took ${amount} damage from ${source}`);
});
```

The scene editor reads the tuple labels as the signal's parameter names.

## Scene connections

The Signals pane of the scene editor wires a signal without code, so neither
script references the other. A signal can:

- call a public method of another component, with the signal's arguments. The
  lifecycle hooks (`awake`, `start`, `update`, `fixedUpdate`, `onDestroy`) are
  not offered.
- show, hide or destroy an actor.
- emit a [game signal](#game-signals).

Actors inside prefab and template instances can be connected too. A connection
made from a scene belongs to that instance only. The
[scene file](../systems/scene-file.md#connections) stores them.

## Game signals

A signal that a script exports is shared by every scene and prefab of the game,
and lives as long as the game does.

```ts
// signals.ts
import { SignalEvent } from "@jolly-pixel/ecs";

export const alarmRaised = new SignalEvent<[level: number]>();
```

In the Signals pane, pick the script to emit `alarmRaised` from the signal of a
component, or to call a method each time it is emitted. A script imports it:

```ts
import { Behavior } from "@jolly-pixel/ecs";
import { alarmRaised } from "./signals.ts";

export class Guard extends Behavior {
  awake() {
    this.listen(alarmRaised, (level) => this.wakeUp(level));
  }

  wakeUp(level: number) {}
}
```

Use `listen` rather than `connect` here: the signal outlives the scene, and
`listen` disconnects when the component is destroyed.

## See also

- [Behavior](./behavior.md)
- [ActorComponent](../actor/actor-component.md)
