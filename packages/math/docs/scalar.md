# Scalars

## `clamp()`

```ts
function clamp(value: number, min: number, max: number): number;
```

`value` limited to `[min, max]`. `min` must not exceed `max`.

## `lerp()`

```ts
function lerp(a: number, b: number, alpha: number): number;
```

`a` at `alpha` 0 and `b` at `alpha` 1. `alpha` is not clamped.

## Angle constants

```ts
const DEGREES_TO_RADIANS: number; // Math.PI / 180
const RADIANS_TO_DEGREES: number; // 180 / Math.PI
```
