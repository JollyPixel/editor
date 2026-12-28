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
awakes. Input listeners are removed when the behavior is destroyed.

The decorators work with standard decorators and with TypeScript's
`experimentalDecorators`. Standard decorators store their declarations in
`Symbol.metadata`, which ECS defines as `Symbol.for("Symbol.metadata")`
when the runtime lacks it.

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

An `Easing` field holds an `Easing`, exported by this package from
`@jolly-pixel/math`. A scene file stores its `toJSON()` object, such as
`{ "type": "quad", "direction": "out" }`.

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

The `Actor` type references another actor, stored by `persistentId` in a
scene file. An id no live actor holds logs a warning and leaves `null`. The
reference is not cleared when the target is destroyed: check
`pendingForDestruction` before using it.

```ts
@SceneProperty({ type: "Actor" })
target: Actor | null = null;
```

The `Sound` type references a sound asset. A
scene file stores it in the component's asset slot named
`scriptPropertySlot(field)` (`property:<field>`), not in `properties`, so
the scene loads the sound before the behavior starts. An empty slot, or one
holding another asset kind, leaves `null`.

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

Names the components a behavior needs on its actor. It waits for all of them
to start, and pauses while one is missing:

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
  [driven objects](../actor/actor-component.md#driving-objects) run only while
  every requirement is there. A requirement counts from the moment it is added,
  started or not, so two behaviors can require each other.
- A `@SceneActorComponent` field of a required class, or of a class it extends,
  is looked up again before the next hook once that component was added or
  replaced. Other fields keep their value. `start()` never runs twice: set up a
  replaced component with
  [`bindTo`](../actor/live-ref.md#reacting-to-a-new-target).
- `awake()`, timers, signals and `@InputListener` methods do not wait. Read a
  [live reference](../actor/live-ref.md) there: a field keeps the removed
  component until the behavior resumes.
- A behavior held back before its `start()` logs one warning per missing
  component, in the `ecs.behavior` namespace.
- `@Requires(RigidBody, ModelRenderer)` takes several classes. A subclass adds
  its own to those of its parent.
- The scene editor's inspector warns about a missing component it can add
  itself. It reads the decorator of the behavior only, not of its parent.

### `@InputListener`

Binds a method to an input event by its `InputListenerType` dot-path name,
from `@jolly-pixel/controls`.

```ts
@InputListener("keyboard.down")
onKeyDown(event: KeyboardEvent) {
  // …
}
```

### `@EditorPreview`

Lets the scene editor run the behavior in its viewport, with its
`awake`, `start`, `update` and `fixedUpdate` hooks, so a scene shows
moving platforms or animated props without playing the game. Subclasses
inherit the mark. `isEditorPreview(BehaviorClass)` reads it.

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
- What it writes to its actor, such as the transform, never reaches the
  scene file. The editor writes the saved values back when the preview
  stops, restarts, or the actor is selected.
- A hook or a [driven object](../actor/actor-component.md#driving-objects)
  that throws stops that behavior only and logs an `error` in the
  `ecs.behavior` namespace.

## Properties

`properties` passed as an option are assigned to the behavior's fields after
its field initializers, before `@SceneProperty` defaults resolve:

```ts
actor.addComponent(PlayerBehavior, {
  properties: { speed: 0.1 }
});
```

## Scene files

A [scene file](../systems/scene-file.md) names a behavior by a string,
because minified builds rename classes. Give `ScriptDefinition` a record
from each name to its behavior class:

```ts
const script = new ScriptDefinition({
  Player: PlayerBehavior
}, {
  assetTypes: SCRIPT_ASSET_TYPES
});
```

`assetTypes` gives the asset type each asset property type loads.
`SCRIPT_ASSET_TYPES` maps `Sound` to `SoundAssetType`. Without it, `Sound`
properties stay `null`.

```ts
interface ScriptData {
  behavior: string;
  properties: JSONObject;
}
```

- Each value in `properties` is converted through the field's
  `@SceneProperty` type: `[0, 1, 0]` becomes `{ x: 0, y: 1, z: 0 }` and
  `"#ff0000"` stays a `Color` string. A value that does not fit the type is dropped, so the field keeps
  its initializer. A key without a `@SceneProperty` field is ignored.
- The `script` asset slot holds a loaded script module, `ScriptModule`, the
  record of its exports (`SCRIPT_MODULE_ASSET`, kind `script`). When a component
  references one, the behavior is the module's export named `behavior`, and
  the record given to the constructor is not read. The constructor record
  defaults to `{}`.
- An unregistered name, or a module export that is not a `Behavior` subclass,
  logs a warning and builds no behavior. Edit mode builds none either.
- `createPreview(actor, data, module, assets)` builds the behavior for an
  editor preview, from a script module the caller loaded itself. It returns
  `null`, without a warning, when the module has no such behavior or the
  behavior is not marked `@EditorPreview`.
- `capture(behavior)` writes each `@SceneProperty` field back in its stored
  form. `owns(component)` accepts instances of a registered class, not of a
  subclass.
- `SCENE_PROPERTY_TYPES` lists the value types (`Actor` and `Sound` excluded;
  `BehaviorPropertyType` includes them). `ASSET_PROPERTY_TYPES` lists the
  asset types, and `isScriptPropertySlot(slot)` tells a property slot apart.
  `inferScenePropertyType(value)` guesses one from a stored value, or returns
  `null`.

## See also

- [ActorComponent](../actor/actor-component.md)
- [Signal](./signal.md)
- [Tween](../motion/tween.md)
