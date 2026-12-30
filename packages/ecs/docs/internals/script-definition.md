# Script definition

`ScriptDefinition` is the `Script`
[component definition](../systems/component-definition.md): it builds the
[behaviors](../components/behavior.md) of a scene file.

```ts
interface ScriptData {
  behavior: string;
  properties: JSONObject;
}
```

- The `script` asset slot holds a `ScriptModule`, the record of a script's
  exports (`SCRIPT_MODULE_ASSET`, kind `script`). The behavior is the export
  named `behavior`. Without the slot, the name is looked up in the record given
  to the constructor.
- A `Sound` property is stored in the asset slot `scriptPropertySlot(field)`,
  which is `property:<field>`, not in `properties`.
  `isScriptPropertySlot(slot)` recognizes one.
- An `Actor` or component class property is stored in the
  [binding](../systems/scene-file.md#bindings) of the same name. An actor id left
  in `properties` by an older scene is still read.
- `owns(component)` accepts instances of a known class, not of a subclass. The
  registered behaviors are known, and every behavior a `script` asset exports
  once `create` has resolved it.
- `captureReferences(component, ids, stored)` gives the script asset, the assets
  its fields hold and the targets of its reference fields. A behavior added by
  code gets the script its class came from. A value the world's
  `assetCoordinator` did not load is left out.

### createPreview(actor, data, module, { assets, bindings }): Behavior | null

Builds the behavior for an editor preview, from a script module the caller
loaded. `null` when the module has no such behavior or it is not marked
`@EditorPreview`.

It sets `containsErrors` on `actor.components`: from then on, an error in code the engine
calls on one of its components (hooks, driven steps, timers, signal listeners,
bindings, cleanup) removes that component and is logged. An actor created under
it starts with the same value. The flag stays set once the preview ends. It is
`false` in play, where the error goes through.

`isEditorPreview(BehaviorClass)` reads the mark.

## Property types

- `SCENE_PROPERTY_TYPES`: the types stored as values.
- `ASSET_PROPERTY_TYPES`: the types stored in an asset slot.
- `ReferencePropertyType`: `"Actor"`, a component class, or a function that
  returns one.
- `BehaviorPropertyType`: all of them.
- `convertSceneProperty(value, type)` returns the closest stored value of a type:
  the value itself when it fits, what carries over from another type, or the
  type's default. `null` gives the default.
- `inferScenePropertyType(value)` guesses the type of a stored value, or returns
  `null`.
