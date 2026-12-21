# MarqueeBox

An empty, axis-aligned box with animated two-color dashed edges, to show a 3D selection. Requires `THREE.WebGPURenderer`.

```ts
import { MarqueeBox } from "@jolly-pixel/three";

const marquee = new MarqueeBox({
  position: { x: 4, y: 0, z: -2 },
  size: { x: 6, y: 3, z: 3 }
});

scene.add(marquee);
```

`position` is the **min corner**. Use [`BoxControls`](./BoxControls.md) to move and resize the box with the pointer.

The dashes only move when the renderer runs through `setAnimationLoop()`.

## Options

```ts
interface MarqueeBoxOptions {
  position?: THREE.Vector3Like; // origin, in parent space
  size?: THREE.Vector3Like; // 1 on each axis, in world units
  width?: number; // 2, in CSS pixels
  dashLength?: number; // 0.5, one dash plus one gap, in world units
  ratio?: number; // 0.5, share of dashLength drawn as dash
  speed?: number; // 1.5 dash lengths per second, 0 freezes, negative reverses
  colors?: readonly [dash: THREE.ColorRepresentation, gap: THREE.ColorRepresentation]; // white, black
  xray?: boolean; // false, draw through other geometry
}
```

`dashLength` is adjusted slightly so that the pattern closes without a seam.

`MarqueeBox.Defaults` holds the style defaults. Changing it affects boxes created afterward.

## Properties

`size`, `min` and `state` work as on [`AreaBox`](./AreaBox.md#properties), but `state` does not change the look.

`edges` carries the live style: `width`, `dashLength`, `ratio`, `speed`, `colors` and `xray`.

```ts
marquee.edges.speed = 0;
marquee.edges.colors = ["#ffd400", "#1a1a1a"];
```

## Methods

`copySizeTo()`, `toBox3()`, `fromBox3()` and `dispose()` work as on [`AreaBox`](./AreaBox.md#methods).
