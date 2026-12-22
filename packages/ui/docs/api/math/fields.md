# Math fields

Fields for vectors, rotations and transforms. All but `jolly-transform`
implement the [shared field API](../field/shared-field-api.md), and each axis
input works like a [`jolly-number`](../controls/fields.md#jolly-number).

```ts
const field = document.querySelector("jolly-vector3");
field.value = mesh.position;
```

They take [structural values](./types.md), so a `THREE.Vector3` fits. Each axis
can be `Mixed` on its own.

## `jolly-vector2`, `jolly-vector3`, `jolly-vector4`

```ts
interface Vector3 {
  value: VectorValue<"x" | "y" | "z">;
  step: number; // default 0.1
  min: number; // default -Infinity
  max: number; // default Infinity
  axisLabels: Partial<Record<"x" | "y" | "z", string>>;
  axisStyle: AxisStyle; // attribute axis-style
}
```

`jolly-vector2` adds `axes`, the plane it edits: `"xy"` (default), `"xz"` or
`"yz"`. The value carries the same keys:

```html
<jolly-vector2 label="Size" axes="xz" step="1"></jolly-vector2>
```

```ts
field.value = { x: 4, z: 6 };
```

`axisLabels` changes the accessible names only.

## `jolly-quaternion`

Edits Euler angles in degrees, XYZ order, and holds a quaternion.

```ts
interface Quaternion {
  value: QuatLike | typeof Mixed; // default identity
  step: number; // degrees, default 1
  axisLabels: Partial<Record<"x" | "y" | "z", string>>;
  axisStyle: AxisStyle;
}
```

## `jolly-point2d`

Edits `x` and `y` on a draggable pad.

```ts
interface Point2d {
  value: VectorValue<"x" | "y">; // default { x: 0, y: 0 }
  step: number; // default 0.01
  min: number; // default 0
  max: number; // default 1
}
```

## `jolly-transform`

Position, rotation and scale rows.

```ts
const transform = document.querySelector("jolly-transform");
transform.value = {
  position: mesh.position,
  rotation: mesh.quaternion,
  scale: mesh.scale
};
```

```ts
interface Transform {
  value: TransformLike; // property only, default identity
  default: TransformDefault | undefined; // property only
  // Property only: editors, disabled, readonly and error of each row.
  state: TransformFieldState;
  positionLabel: string; // default "Position"
  rotationLabel: string; // default "Rotation"
  scaleLabel: string; // default "Scale"
  // attribute rotation-format, default "quaternion"
  rotationFormat: "quaternion" | "euler";
  labelPosition: "inline" | "top" | "auto";
  stackBelow: number; // default 200
  axisStyle: AxisStyle | undefined;
}

interface TransformChangeDetail {
  value: TransformLike; // the whole transform
  field: "position" | "rotation" | "scale"; // the edited row
}
```

- `jolly-input` and `jolly-change` carry a `TransformChangeDetail`.
- With `"euler"`, rotations are `{ x, y, z }` in degrees.

## Axis markers

`axisStyle` is `"corner"` (default, a coloured triangle), `"chip"` or
`"letter"`. Set the class default before creating fields to change them all:

```ts
import { Vector3 } from "@jolly-pixel/ui/elements/vector3";
import { Quaternion } from "@jolly-pixel/ui/elements/quaternion";

Vector3.Defaults.axisStyle = "letter"; // every vector field
Quaternion.Defaults.axisStyle = "letter";
```

- `--jolly-axis-letter-width`
