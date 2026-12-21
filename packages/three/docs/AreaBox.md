# AreaBox

A translucent, axis-aligned box for zones such as spawns or triggers, with an outline and an optional nameplate. Requires `THREE.WebGPURenderer`.

```ts
import { AreaBox } from "@jolly-pixel/three";

const area = new AreaBox({
  position: { x: 4, y: 0, z: -2 },
  size: { x: 6, y: 1, z: 3 },
  color: "#4da3ff",
  displayName: "Spawn"
});

scene.add(area);
```

`position` is the **min corner**, not the center. Use [`BoxControls`](./BoxControls.md) to move and resize the box with the pointer.

## Options

```ts
interface AreaBoxOptions {
  position?: THREE.Vector3Like; // origin, in parent space
  size?: THREE.Vector3Like; // 1 on each axis, in world units
  color?: THREE.ColorRepresentation; // "#4da3ff"
  opacity?: number; // 0.75, fill only
  edges?: {
    show?: boolean; // true
    width?: number; // 2, in CSS pixels
    opacity?: number; // 1
  };
  shadeFaces?: boolean; // true, a different brightness per face
  displayName?: string; // no nameplate when omitted
}
```

`AreaBox.Defaults` holds the appearance defaults. Changing it affects boxes created afterward.

## Properties

```ts
size: THREE.Vector3; // reads a copy, assign to resize
color: THREE.Color; // reads a copy, assign to repaint
state: "idle" | "hovered" | "active"; // emphasis, "active" while BoxControls is attached
displayName: string | undefined; // assign to add or rename the nameplate
label: AreaBoxLabel | null;
readonly min: THREE.Vector3; // alias of position
readonly fill: AreaBoxFill;
readonly edges: AreaBoxEdges | null; // null when edges.show is false
```

Raycast `fill` to pick an area:

```ts
const hits = raycaster.intersectObjects(areas.map((area) => area.fill), false);
```

## Methods

### copySizeTo(target?): THREE.Vector3

Writes the size into `target`, to avoid the copy made by `size`.

### toBox3(target?): THREE.Box3

Returns the bounds in parent space.

### fromBox3(box): void

Moves and resizes the area to match `box`.

### dispose(): void

Releases the GPU resources. Remove the area from its parent separately.
