# Grid

A plane grid with cell lines, thicker section lines, colored axes and distance fading. It follows the camera and needs no update call. Requires `THREE.WebGPURenderer`.

```ts
import { Grid } from "@jolly-pixel/three";

const grid = new Grid({
  cell: { size: 1 },
  section: { size: 10 }
});

scene.add(grid);
```

## Options

Options marked *fixed* cannot change after construction; use `cloneWith()` instead.

```ts
interface GridOptions {
  plane?: "xz" | "xy" | "yz"; // "xz", fixed
  offset?: number; // 0, along the plane normal
  enabled?: boolean; // true, alias of visible
  doubleSided?: boolean; // false, fixed, also draw the grid from below
  infiniteGrid?: boolean; // false, fixed, no visible edge
  extent?: number; // fade.distance * 4, at least 200, ignored when infinite
  followCamera?: boolean; // true unless fade.from is "origin", ignored when infinite
  cell?: {
    style?: "lines" | "cross"; // "lines", fixed
    size?: number; // 1, in world units
    color?: THREE.ColorRepresentation; // "#393939"
    thickness?: number; // 1, in pixels
  };
  section?: {
    show?: boolean; // true
    style?: "lines" | "cross"; // "lines", fixed
    size?: number; // 10, in cells
    color?: THREE.ColorRepresentation; // "#787878"
    thickness?: number; // 2, in pixels
  };
  crossSize?: number; // 0.2, cross half-length, in cells
  hideCellOnSection?: boolean; // false, hide cell lines under section lines
  hideCellOnSectionFadeWidth?: number; // 0.5, in cells
  fade?: {
    from?: "camera" | "origin" | "target"; // "camera", fixed
    target?: THREE.Object3D; // required when from is "target"
    distance?: number; // 100, in world units
    strength?: number; // 1, curve exponent
  };
  axes?: {
    show?: boolean; // true
    thickness?: number; // 2, in pixels
    xColor?: THREE.ColorRepresentation; // "#e54b4b"
    yColor?: THREE.ColorRepresentation; // "#4bc94b"
    zColor?: THREE.ColorRepresentation; // "#4b7bc9"
  };
}
```

`fade.from` is the point the grid fades away from. A finite grid is also centered on it, unless `followCamera` is `false`.

`Grid.Defaults` holds the default of every option. Changing it affects grids created afterward.

## Properties

```ts
extent: number;
cellSize: number;
cellThickness: number;
sectionSize: number;
sectionThickness: number;
showSection: boolean;
crossSize: number;
hideCellOnSection: boolean;
hideCellOnSectionFadeWidth: number;
showAxes: boolean;
axisThickness: number;
fadeDistance: number;
fadeStrength: number;
followCamera: boolean;
offset: number;
enabled: boolean;
```

Changing `showSection`, `showAxes` or `hideCellOnSection` recompiles the shader: toggle them, but do not animate them.

Colors are changed through `value`, on `cellColor`, `sectionColor`, `xAxisColor`, `yAxisColor` and `zAxisColor`:

```ts
grid.cellColor.value = "#ff0000";
```

`grid.fade.target` can be replaced at any time. Without a target, the grid falls back to the camera.

## Methods

### toOptions(): GridOptions

Returns the current state of the grid as options.

### cloneWith(overrides?): Grid

Creates a new grid from the current state and `overrides`. The source grid is left as is.

```ts
const next = grid.cloneWith({ cell: { style: "cross" } });
scene.remove(grid);
grid.dispose();
scene.add(next);
```

### dispose(): void

Releases the geometry and material. Remove the grid from its parent separately.
