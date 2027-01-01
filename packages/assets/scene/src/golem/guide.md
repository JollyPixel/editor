A scene is a tree of actors and folders, read as `nodes`. Each actor has an `id`, a `name`, a `parentId` (`null` at the root), `visible`, a `transform` and `components`, plus `layers` (a bit mask, absent for layer 0 only) when it is drawn on other render layers. A folder is `{ "kind": "folder", id, name, parentId, visible }`: it groups actors in the editor and the game never sees it, so an actor in a folder is placed relative to its nearest actor ancestor. A hidden folder hides its actors in the editor only.

- y is up, rotations are Euler angles in degrees, scale is a factor.
- Add actors with the `addActors` intent, or `scene.addActors({ parentId, actors })` in a script, which takes the intent's input. A spec needs only a `name`; `transform` fields, `visible`, `layers` (layer numbers 0 to 31), `components` (`{ type, data?, assets? }`) and nested `children` are optional. It answers the new ids, parents before children:

```json
{
  "actors": [{
    "name": "Tower",
    "transform": { "position": { "x": 4, "y": 0, "z": -2 } },
    "children": [{ "name": "Roof", "transform": { "position": { "x": 0, "y": 6, "z": 0 } } }]
  }]
}
```

- The intents name actors by name or id. When several actors share a name, the error lists their ids: retry with one. Component asset slots take an asset id or a catalog path, such as `{ "model": "models/tree.obj" }`.
- A `Script` field declared with `@SceneProperty({ type: "Actor" })` or `@SceneProperty({ type: Door })` refers to another actor or component. Fill it with `references` in the component spec, such as `{ "target": { "actor": "Gate" }, "door": { "actor": "Gate", "component": "Door" } }`. The target must already be in the scene: add it first. On an existing component, send `{ "action": "component-bindings-changed", "id": "…", "bindings": { "property:target": { "actor": "…" }, "property:door": { "component": "…" } } }` with ids; `null` clears a field.
- A `Script` field declared with `@SceneProperty({ type: "Sound" })` is an asset slot named `property:<field>`, such as `"assets": { "script": "scripts/door.ts", "property:opened": "sounds/creak.ogg" }`.
- `transformActors` changes only the transform fields you give. `moveActors` keeps each actor's transform relative to its new parent, so move first, then transform when the actor should stay in place.
- `removeActors` removes the actors with their children; `addComponents` adds components to one actor. The script methods have the same names.
- `useEnvironment` points the scene at an `environment` asset, by id or path; `null` goes back to the default environment.

- With raw commands you choose the ids of new actors and components: use `crypto.randomUUID()`.
- `node-added` adds one actor or folder with its descendants. The first node in `nodes` goes under an existing `parentId` (or the root); each later one must name a parent listed before it. Add several root nodes with one command each. Every transform field of an actor is required:

```json
{
  "action": "node-added",
  "nodes": [{
    "id": "4b1c…",
    "name": "Tree",
    "parentId": null,
    "visible": true,
    "transform": {
      "position": { "x": 4, "y": 0, "z": -2 },
      "rotation": { "x": 0, "y": 35, "z": 0 },
      "scale": { "x": 1, "y": 1, "z": 1 }
    },
    "components": []
  }]
}
```

- `node-moved` needs an actor's `transform` relative to its new parent and refuses one for a folder. `node-renamed`, `node-visibility` and `node-removed` take actors and folders alike.
- A node with `locked: true` is one a person froze in the editor, along with everything under it: leave its transform and place in the tree alone unless asked, and lock or unlock one with `{ "action": "node-lock-changed", "id": "…", "locked": true }`.
- `actor-transformed` takes only the transform fields that change: `{ "action": "actor-transformed", "id": "…", "transform": { "position": { "x": 0, "y": 1, "z": 0 } } }`.
- A component has an `id`, a `type`, `data` and `assets`, which maps a slot to `{ "id": <asset id>, "kind": <kind> }`.
- A new scene starts empty. Play shows it only through a `Camera` component, and the `default` environment has no light, so add a camera and at least one `Light`. Its sky, fog and overall light come from its environment, an `environment` asset: `asset_open` on one gives its guide.

## Signals

A component can emit signals, such as `contactStarted` on a `RigidBody` or a `readonly pulled = new SignalEvent()` field of a script's behavior. The `connectSignals` intent wires them without code. Each connection names the `component` that holds it, then either its `signal` or a game signal it listens to (`on`), then what happens:

```json
{
  "connections": [
    { "component": { "actor": "Lever", "component": "Lever" }, "signal": "pulled", "target": { "actor": "Gate", "component": "Door" }, "method": "open" },
    { "component": { "actor": "Lever", "component": "Lever" }, "signal": "pulled", "actor": "Hint", "action": "hide" },
    { "component": { "actor": "Lever", "component": "Lever" }, "signal": "pulled", "emit": { "script": "scripts/signals.ts", "name": "alarmRaised" } },
    { "component": { "actor": "Guard", "component": "Guard" }, "on": { "script": "scripts/signals.ts", "name": "alarmRaised" }, "target": { "actor": "Guard", "component": "Guard" }, "method": "wakeUp" }
  ]
}
```

- `method` is a public method of the target's behavior, other than `awake`, `start`, `update`, `fixedUpdate` and `onDestroy`. An `AudioSource` has `play`, `stop`, `pause` and `resume`.
- `action` is `show`, `hide`, `toggle` or `destroy`, applied to `actor`.
- With `on`, `target` is usually the `component` itself, or `actor` its own actor. The connection ends when the `component` is destroyed.
- A game signal is a `SignalEvent` constant that a script exports: `export const alarmRaised = new SignalEvent();`. Every scene and prefab of the game shares it.
- `"once": true` disconnects after the first emit. Replace a connection with `{ "action": "connection-changed", "componentId": "…", "connection": { "id": "…", … } }`, where `target`, `actor` and `script` take ids, and remove it with `{ "action": "connection-removed", "componentId": "…", "id": "…" }`.

## Templates

Many actors that differ only by their transform, such as trees, crates or lamps, share one template. A template is a root node `{ "kind": "template", … }` with components and children; the game never shows it. An instance is an actor with `"template": { "id": … }`: it takes the template's components and children, and follows every later change to it.

- `addTemplates` adds templates, with `components` and `children` like an actor spec. `"exported": true` lets other scenes place instances of it.
- `placeInstances` places instances of a template, named by name or id, each with an optional `name` and `transform`. A template that another scene shares takes its id and `scene`, the scene asset's id or catalog path.
- An instance's own `components` and children add to the template's. Its template's content shows in `nodes` under the template, not under each instance.
- Edit a template with the usual intents and commands on its node and its children; it has no transform. `template-exported` (`{ "action": "template-exported", "id": "…", "exported": true }`) shares it or stops sharing it.

## Scene components

The golem refuses a type, a slot or an asset kind that the studio's kind packages do not declare, and the error lists the types the studio has. These are the first-party ones:

| Type | Asset slots | Draws |
|---|---|---|
| `Mesh` | `shader` (optional) | a primitive shape: floors, walls, props |
| `Model` | `model` (an imported OBJ, FBX or glTF), `shader` | an imported model |
| `VoxelModel` | `model` (a `voxelmodel`) | a voxel model |
| `VoxelMap` | `map` (a `voxelmap`) | a voxel map |
| `Text` | `font` (optional) | 3D text |
| `Camera` | | a camera |
| `Light` | | a light: `kind` is `directional`, `point`, `spot`, `hemisphere` or `ambient` |
| `Script` | `script` | a behavior written in a `script` asset |
| `RigidBody` | | physics for the actor |

A `Mesh` takes `geometry` and `material`. Missing fields keep their default: a 1×1×1 white box.

```json
{
  "type": "Mesh",
  "data": {
    "geometry": { "kind": "box", "width": 20, "height": 0.2, "depth": 20 },
    "material": { "color": "#6b8f4e", "roughness": 0.9 },
    "receiveShadow": true
  }
}
```

`geometry.kind` is `box` (`width`, `height`, `depth`), `sphere` (`radius`), `plane` (`width`, `height`), `cylinder` (`radiusTop`, `radiusBottom`, `height`), `cone`, `torus` or `capsule`. A shape is centred on its actor, so a box of height 4 standing on the floor sits at y 2. The full data of each type is in `jollypixel://docs/engine/systems/scene-file.md` and the pages it links, such as `jollypixel://docs/engine/components/renderers.md` and `jollypixel://docs/engine/components/light.md`.
