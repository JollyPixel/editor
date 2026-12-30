# Behavior

A `Behavior` is the [ActorComponent](../actor/actor-component.md) for game
scripts. Decorators declare its scene properties, component references and
input listeners; [signals](./signal.md) let other scripts react to it.

```ts
import {
  Behavior,
  SceneProperty,
  SceneActorComponent,
  SignalEvent
} from "@jolly-pixel/ecs";
import { ModelRenderer } from "@jolly-pixel/backend.three";

export class PlayerBehavior extends Behavior {
  readonly punched = new SignalEvent();

  @SceneProperty({ type: "number" })
  speed = 0.05;

  @SceneActorComponent(ModelRenderer)
  model: ModelRenderer;

  awake() {
    this.actor.transform.local.rotateEulerAngles(
      { x: -Math.PI / 2, y: 0, z: 0 }
    );

    this.model.animation.renameClips(
      (name) => name.slice(name.indexOf("|") + 1).toLowerCase()
    );
    this.model.animation.play("idle_loop");
    this.model.animation.fadeDuration = 0.25;
  }

  fixedUpdate() {
    const { input } = this.actor.world;

    if (input.mouse.isDown("left")) {
      this.punched.emit();
    }
  }

  update() {
    const { input } = this.actor.world;

    if (input.mouse.isDown("left")) {
      this.model.animation.play("punch_jab");
    }
    else {
      this.model.animation.play("idle_loop");
    }
  }
}
```

## Decorators

Decorators are resolved right before `awake()`, so a component referenced
with `@SceneActorComponent` may be added to the actor in any order before it
awakes. Both standard decorators and TypeScript's `experimentalDecorators` work.

### `@SceneProperty`

Exposes a field as a configurable property in the scene editor.
Supported types: `string`, `number`, `boolean` (and their array
variants), `Vector2`, `Vector3`, `Vector4`, `Color`, `Easing`. A vector field
holds a plain object (`{ x, y }`, `{ x, y, z }`, `{ x, y, z, w }`) and a color
field a `"#rrggbb"` string. Any object with those numeric keys, such as a
three.js `Vector3`, is saved by its components.

```ts
@SceneProperty({ type: "number", label: "Speed", description: "Movement speed" })
speed = 0.05;
```

An `Easing` field holds an `Easing`, exported by this package:

```ts
@SceneProperty({ type: "Easing", label: "Ease" })
ease = Easing.create("cubic");

@SceneProperty({ type: "number", label: "Height" })
height = 2;

heightAt(progress: number): number {
  return this.height * this.ease.evaluate(progress);
}
```

A field left `undefined` gets the type default: `""`, `0`, `false`, an empty
array, a zero vector, `"#000000"` or `Easing.linear`.

A field can also refer to something else in the scene, picked in the scene
editor. `"Actor"` refers to an actor. A component class refers to a component of
that class or of a subclass:

```ts
import { Door } from "./door.ts";

export class Lever extends Behavior {
  @SceneProperty({ type: "Actor" })
  target: Actor | null = null;

  @SceneProperty({ type: Door })
  door: Door | null = null;

  start() {
    this.door?.open();
  }
}
```

- The field holds the actor or component itself. It is set before `awake()`, but
  its target may not have awoken yet: use it from `start()`.
- It is `null` when nothing is picked. It is `null` with a warning when the
  target no longer exists or has another class.
- In an [editor preview](#editorpreview), a target that is built again replaces
  the old one in the field.
- It is not cleared when the target is destroyed: check `pendingForDestruction`
  before using it.
- Write `type: () => Door` when the two scripts import each other.
- The picker follows `extends` within one script file: a subclass whose parent
  is in another file is offered for that parent, not for the parent's own.

The `Sound` type references a sound asset, loaded before the behavior awakes. It
is `null` when no sound is picked.

```ts
@SceneProperty({ type: "Sound" })
jump: Sound | null = null;

jumpNow() {
  if (this.jump !== null) {
    this.actor.world.audio.play(this.jump);
  }
}
```

### `@SceneActorComponent`

Binds a field to a sibling component on the same actor, once, before `awake()`.
For a component that is added, removed or replaced later, use a
[live reference](../actor/live-ref.md).

```ts
@SceneActorComponent(ModelRenderer)
model: ModelRenderer;
```

### `@Requires`

Names the components a behavior needs on its actor. The behavior starts once they
are all there, and pauses while one is missing:

```ts
@Requires(RigidBody)
export class Player extends Behavior {
  @SceneActorComponent(RigidBody)
  rigidBody!: RigidBody;

  fixedUpdate(deltaTime: number) {
    this.move(this.rigidBody.body, deltaTime);
  }
}
```

- `start()`, `update()`, `fixedUpdate()` and
  [driven objects](../actor/actor-component.md#driving-objects) wait for the
  required components. `awake()`, timers, signals and `@InputListener` methods do
  not: read a [live reference](../actor/live-ref.md) there.
- A `@SceneActorComponent` field of a required class follows a replaced
  component. `start()` never runs twice: set up the new one with
  [`bindTo`](../actor/live-ref.md#reacting-to-a-new-target).
- `@Requires(RigidBody, ModelRenderer)` takes several classes. A subclass adds
  its own to those of its parent.
- A missing component logs a warning, and the scene editor shows one.

### `@InputListener`

Binds a method to an input event by its `InputListenerType` dot-path name,
from `@jolly-pixel/controls`.

```ts
@InputListener("keyboard.down")
onKeyDown(event: KeyboardEvent) {
  // …
}
```

### Editable destinations

For several named destinations shared by scripts, see [Points](./points.md).

Use `gizmo: "point"` on a `Vector3` property to edit a destination in the
scene viewport. Select the actor, click the diamond and drag a translation
handle. The line starts at the saved actor position. Grid snapping uses the
scene's move step. Escape cancels a drag. A completed drag is one undo step.
The inspector edits the same three numbers.

The vector is an offset in the parent's coordinate system, in scene units.
The actor's own rotation and scale do not change the offset. Moving or
duplicating the actor carries its destination along. Use a numeric literal
for the default so the editor can display it without running the script.
A missing or unreadable default displays at zero until overridden.
Only a `Vector3` property accepts a point gizmo. The actor's own gizmo covers
a point left at zero: pick the script under the actor in the hierarchy to
reach it.

For a moving platform, place the actor at the starting dock and capture
that position once. The existing model and kinematic body stay on the
actor. This example replaces the Start and End siblings and their container.

```ts
import { Behavior, Easing, EditorPreview, SceneProperty, Tween } from "@jolly-pixel/ecs";

@EditorPreview()
export class MovingPlatform extends Behavior {
  @SceneProperty({ type: "Vector3", gizmo: "point" })
  destination = { x: 9, y: 0, z: 0 };

  @SceneProperty({ type: "number" })
  duration = 4;

  @SceneProperty({ type: "number" })
  pause = 1;

  @SceneProperty({ type: "Easing" })
  easing = Easing.from({ type: "sine", direction: "inOut" });

  start() {
    const { local } = this.actor.transform;
    const origin = { ...local.position };
    const { x, y, z } = this.destination;
    const travel = new Tween({
      duration: Math.max(0.01, this.duration),
      easing: this.easing,
      apply: (value) => {
        const t = Math.min(1, Math.max(0, value));
        local.position = {
          x: origin.x + x * t,
          y: origin.y + y * t,
          z: origin.z + z * t
        };
      }
    });
    this.drive(travel).pingPong({ hold: Math.max(0, this.pause) });
  }
}
```

### `@EditorPreview`

Lets the scene editor run the behavior in its viewport, with its
`awake`, `start`, `update` and `fixedUpdate` hooks, so a scene shows
moving platforms or animated props without playing the game. Subclasses
inherit it.

```ts
@EditorPreview()
export class MovingPlatform extends Behavior {
  fixedUpdate(deltaTime: number) {
    // …
  }
}
```

A previewed behavior runs in the editor's world, and `previewing` is `true`:

- A behavior that [requires](#requires) a component the editor does not build,
  such as a `RigidBody`, never starts.
- `@InputListener` methods are not bound. Check `previewing` before reading
  `world.input`, playing a sound, loading a scene or creating actors.
- What it writes to its actor, such as the transform, is never saved.
- An error in a hook, a timer, a signal listener or a
  [binding](../actor/live-ref.md#reacting-to-a-new-target) stops that behavior
  only and is logged. The same goes for the other components of its actor.

## Properties

Set fields from code with the `properties` option. They are assigned right before
`awake()`:

```ts
actor.addComponent(PlayerBehavior, {
  properties: { speed: 0.1 }
});
```

## Scene files

A [scene file](../systems/scene-file.md) names a behavior by a string,
because minified builds rename classes. `ScriptDefinition` maps each name to its
class:

```ts
const script = new ScriptDefinition({
  Player: PlayerBehavior
}, {
  assetTypes: SCRIPT_ASSET_TYPES
});
```

`SCRIPT_ASSET_TYPES` comes from `@jolly-pixel/backend.three`. Without it,
`Sound` properties stay `null`.

The component's data gives the name and the `@SceneProperty` values:

```json
{
  "behavior": "Player",
  "properties": { "speed": 0.1, "offset": [0, 1, 0], "tint": "#ff0000" }
}
```

- A value of the wrong type is dropped, and the field keeps its initializer. A
  key without a `@SceneProperty` field is ignored.
- An unknown name logs a warning and builds no behavior.

## See also

- [ActorComponent](../actor/actor-component.md)
- [Signal](./signal.md)
- [Tween](../motion/tween.md)
