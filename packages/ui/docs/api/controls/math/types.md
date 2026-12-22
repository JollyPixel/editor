# Math value types

```ts
interface Vec2Like {
  readonly x: number;
  readonly y: number;
}

// Vec3Like adds z. Vec4Like and QuatLike add z and w.

interface TransformLike {
  readonly position: Vec3Like;
  readonly rotation: QuatLike;
  readonly scale: Vec3Like;
}

type VectorValue<TAxis extends string> =
  | Record<TAxis, number>
  | Record<TAxis, FieldValue<number>> // Mixed per axis
  | typeof Mixed;

type Vector2Pair = "xy" | "xz" | "yz";
type AxisStyle = "corner" | "chip" | "letter";
```

## Functions

- `isVec2Like`, `isVec3Like`, `isVec4Like`, `isQuatLike`, `isTransformLike`:
  type guards. Extra axes pass.
- `parseVec2Pair(value)`: the plane of a two-axis value, else `null`.
- `snapshotComponents(value)`: a plain copy of the numeric axes.
- `copyComponents(target, source)`: writes the numeric axes `target` already
  has, in place.
