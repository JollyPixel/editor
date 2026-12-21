# StrokedLines

Thick lines made of several strokes, such as a colored line on a dark halo. Requires `THREE.WebGPURenderer`.

```ts
import { StrokedLines, polylineSegments } from "@jolly-pixel/three";

const path = new StrokedLines({
  strokes: [
    { color: "#0b0f14", width: 4 },
    { color: "#33e0ff", width: 2 }
  ]
});

path.drawSegments(polylineSegments(points));
scene.add(path);
```

## Options

```ts
interface StrokedLinesOptions {
  strokes: Iterable<LineStroke>; // from back to front
  renderOrder?: number; // 1, of the first stroke, each next one adds 1
  fog?: boolean; // true
}

interface LineStroke {
  color: THREE.ColorRepresentation;
  width: number; // in CSS pixels
  depth?: "visible" | "hidden" | "always"; // "visible"
  writes?: "color" | "depth"; // "color"
  pickable?: boolean; // false, lets a raycaster hit the stroke
}
```

`depth` selects the parts to draw: in front of the scene, behind it, or both.

## Properties

`strokes` holds one `LineSegments2` per stroke, in the order of the options. Use it to change a stroke:

```ts
const [halo, line] = path.strokes;
halo.visible = false;
line.material.color.set("#ff6b6b");
```

## Methods

### drawSegments(positions): void

Replaces the lines. `positions` lists the start and end of each segment: `x, y, z, x, y, z`. An empty list draws nothing.

### dispose(): void

Releases the geometry and materials. Remove the lines from their parent separately.

## polylineSegments(points, options?): number[]

Converts a path into the positions of its segments. `{ closed: true }` joins the last point to the first one.

## HaloLines

`StrokedLines` with the look of the gizmos: a colored line on a dark halo, dimmed behind the scene.

```ts
const outline = new HaloLines("#4ade80", { seeThrough: false });
outline.drawSegments(positions);
```

```ts
interface HaloLinesOptions {
  fog?: boolean; // true
  pickable?: boolean; // true
  seeThrough?: boolean; // true, also a live property
}
```

### paint(color): void

### fade(opacity): void
