# readScriptOutline

Lists the behaviors of a script with the components they require and their
scene properties, signals and methods, for the scene inspector and Signals pane.

```ts
import { readScriptOutline } from "@jolly-pixel/scripting";

const outline = await readScriptOutline(`
import { Behavior, SceneProperty } from "@jolly-pixel/ecs";

export class Player extends Behavior {
  @SceneProperty({ type: "string[]" })
  tags = ["hero"];
}
`);
// { behaviors: [{ name: "Player", certain: true, bases: ["Behavior"], requires: [], properties: [{ key: "tags", type: "string[]", label: "tags", description: "", default: ["hero"] }], signals: [], methods: [] }], signals: [] }
```

## readScriptOutline(text: string): Promise\<ScriptOutline | null\>

Parses the text with [ts-morph](https://github.com/dsherret/ts-morph) and runs
nothing. The browser build always answers `null`.

A behavior is a class a scene can create: exported under a name other than
`default`, not abstract, and extending `Behavior`, directly or through classes
of the same script. A class exported under two names is listed twice.

`certain` is `false` when the class has no scene property and the outline cannot
follow its parent: one another script declares, or an expression such as
`movable(Behavior)`. Such a class may not be a behavior. A class that extends one
from a package, such as `THREE.Object3D`, is left out unless it has a scene
property.

```ts
import { Enemy } from "./enemy.ts";

export class Orc extends Behavior {} // certain: true
export class Boss extends Enemy {} // certain: false
class Helper extends Behavior {} // left out
```

A scene property is a field decorated with `@SceneProperty({ type })`, where
`type` is a string literal, or a class the script declares or imports. A class,
also written `() => Door`, gives its exported name in `component` instead of a
`type`.

- `label`: the `label` option, or the field name.
- `description`: the `description` option, or `""`.
- `gizmo`: `"point"` when a `Vector3` field asks for it, otherwise absent.
- `default`: read from the field initializer, or `null` when it is missing or
  not a literal.

Defaults the outline reads:

```ts
speed = -0.5; // -0.5
tags = ["hero", "blue"]; // ["hero", "blue"]
spawn = new THREE.Vector3(1, -2, 3); // [1, -2, 3]
end = { x: 9, y: 0, z: 0 }; // [9, 0, 0]
tint = new THREE.Color("#ff8800"); // "#ff8800"
target = null; // null
ease = Easing.create("quad"); // "quad"
bounce = Easing.from({ type: "back", direction: "out", overshoot: 2 });
// { type: "back", direction: "out", overshoot: 2 }
```

A `new` expression or a call is read from its arguments: a single object
literal of literal values gives that object, a single string gives that
string, and other literal arguments give an array. Any other argument makes
the default `null`. An object literal alone is read only as a vector: `x` and
`y`, then optionally `z` and `w`, all numbers.

Scene properties, requirements, signals and methods include those of the parent
classes the script declares, parents first. A redeclared member replaces the
inherited one; a field redeclared without `@SceneProperty` only changes the
default. Members of a parent declared in another file are left out.

```ts
@Requires(RigidBody)
class Enemy extends Behavior {
  @SceneProperty({ type: "number" })
  speed = 1;
}

export class Orc extends Enemy {
  speed = 5;
}
// requires: ["RigidBody"], and "speed" with a default of 5
```

`bases` lists the classes a behavior extends, nearest first, under the name they
are exported with. It stops at the first class declared in another file.

`requires` lists the classes given to `@Requires`, under the name they are
exported with.

```ts
import { RigidBody as Body } from "@jolly-pixel/physics/ecs";

@Requires(Body)
export class Player extends Behavior {}
// requires: ["RigidBody"]
```

A signal is an instance field typed or initialized as `SignalEvent`. Its
parameters come from the tuple type argument; an unlabeled element is named
`arg<index>`.

```ts
readonly damaged = new SignalEvent<[amount: number, source: string]>();
// { key: "damaged", params: [{ name: "amount", type: "number" }, { name: "source", type: "string" }] }
healed: SignalEvent<[number]>;
// { key: "healed", params: [{ name: "arg0", type: "number" }] }
```

A method is a public instance method other than a lifecycle hook (`bind`,
`awake`, `start`, `update`, `fixedUpdate`, `destroy`, `onDestroy`). A
parameter with no type annotation has the type `""`.

Private (`#name`) and static members are left out of both lists.

The `signals` of the outline itself are the `SignalEvent` constants the script
exports, under their exported names.

```ts
export const alarmRaised = new SignalEvent<[level: number]>();
// { key: "alarmRaised", params: [{ name: "level", type: "number" }] }
export let current = new SignalEvent(); // left out
```

## Schemas

`zod/mini` schemas, used to validate an outline
received over the network.

```ts
type ScriptPropertyValue =
  | number | string | boolean
  | (number | string | boolean)[]
  | Record<string, number | string | boolean>;

type ScriptProperty = {
  key: string;
  label: string;
  description: string;
  default: ScriptPropertyValue | null;
} & ({ type: string; gizmo?: "point"; } | { component: string; });

interface ScriptParameter {
  name: string;
  type: string; // as written in the source, "" without an annotation
}

interface ScriptMember {
  key: string;
  params: ScriptParameter[];
}

interface ScriptBehavior {
  name: string;
  certain: boolean;
  bases: string[];
  requires: string[];
  properties: ScriptProperty[];
  signals: ScriptMember[];
  methods: ScriptMember[];
}

interface ScriptOutline {
  behaviors: ScriptBehavior[];
  signals: ScriptMember[];
}
```

- `scriptPropertyValueSchema`
- `scriptPropertySchema`
- `scriptParameterSchema`
- `scriptMemberSchema`
- `scriptBehaviorSchema`
- `scriptOutlineSchema`

`test/outline/engineOutline.spec.ts` builds a script, runs it against the real
engine and compares the properties and requirements it registers with the outline, so a rename
on either side fails there.
