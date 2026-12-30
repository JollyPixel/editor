# Points

Add **Points** to an actor when several scripts share destinations or the
number of destinations varies by instance. For one destination owned by a
script, use an [editable Vector3 property](./behavior.md#editable-destinations).

In the scene inspector, use **Add point**, enter a name and edit the offset.
Each new point starts along positive X, one scene unit per point number.
Select the actor to see the diamonds. Click one to focus its component and
drag the translation handles to move it. Grid snapping uses the scene's
move step. Escape cancels the drag. Undo restores the previous offset.
You can also edit coincident points separately by name in the inspector.

Offsets are measured from the actor's saved position in its parent's
coordinate system. For a root actor these are world axes. Rotating or
scaling the actor itself leaves the offsets unchanged. Moving the actor
in the editor moves its destinations with it.

## Read a destination

```ts
import { Behavior, Points } from "@jolly-pixel/ecs";

export class Elevator extends Behavior {
  start() {
    const points = this.actor.findComponent(Points);
    const dock = points?.get("Upper dock");
    if (!dock) {
      return;
    }

    const { local } = this.actor.transform;
    const origin = { ...local.position };
    local.position = {
      x: origin.x + dock.x,
      y: origin.y + dock.y,
      z: origin.z + dock.z
    };
  }
}
```

For continuous motion, save the origin once before moving. Adding an
offset to the current position every frame accumulates movement.
Use [the moving platform example](./behavior.md#editable-destinations)
with a named offset in place of its destination field.

## Create points from code

```ts
const points = actor.addComponentAndGet(Points, {
  points: [
    { name: "Lower dock", position: { x: 0, y: 0, z: 0 } },
    { name: "Upper dock", position: { x: 0, y: 6, z: 0 } }
  ]
});
```

- The component starts empty when no options are supplied. It copies its inputs.
- `get(name)` returns a fresh `{ x, y, z }` offset or `null` for an unknown name.
  Lookup is case-sensitive.
- `entries()` yields copies of the named points in insertion order.
- Names are trimmed. Empty names become `Point`. The first point with a name
  keeps it, and each duplicate takes the first free number from 2, for example
  `Dock 2`. Renaming a point requires updating scripts that look it up by name.
- Non-finite coordinates become zero. When loading scene data, missing
  and non-numeric coordinates also default to zero.
