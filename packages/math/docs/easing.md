# Easing

`Easing` is an immutable easing curve. `evaluate(t)` maps progress in
`[0, 1]` to eased progress, which starts at 0 and ends at 1.

```ts
import { Easing } from "@jolly-pixel/math";

const ease = Easing.from({ type: "back", direction: "out", overshoot: 1.70158 });
const x = from + ((to - from) * ease.evaluate(elapsed / duration));
```

## `EasingJSON`

```ts
type EasingDirection = "in" | "out" | "inOut" | "outIn";

type EasingJSON =
  | { type: "linear"; }
  | { type: "power"; direction: EasingDirection; power: number; }
  | {
    type: "sine" | "quad" | "cubic" | "quart" | "quint" | "expo" | "circ" | "bounce";
    direction: EasingDirection;
  }
  | { type: "back"; direction: EasingDirection; overshoot: number; }
  | { type: "elastic"; direction: EasingDirection; amplitude: number; period: number; }
  | { type: "cubicBezier"; x1: number; y1: number; x2: number; y2: number; }
  | { type: "steps"; count: number; fromStart: boolean; };
```

- `in` accelerates from rest, `out` decelerates to rest, `inOut` does both,
  `outIn` decelerates to the midpoint then accelerates.
- `power` raises progress to `power`. `quad` to `quint` are powers 2 to 5.
- `cubicBezier` matches CSS `cubic-bezier()`. `y1` and `y2` may leave `[0, 1]`
  to overshoot, within `EASING_BOUNDS.y`.
- `steps` jumps `count` times. `fromStart` jumps at the start of each
  interval, like CSS `steps(n, start)`.

## `Easing.create(type)`

```ts
static create(type: EasingType): Easing;
```

The easing with that type's defaults: direction `"out"`, power 2, overshoot
1.70158, amplitude 1, period 0.3, bezier `0.42, 0, 0.58, 1`, 5 steps.

## `Easing.from(json)`

```ts
static from(json: EasingJSON): Easing;
```

Copies `json`, drops unknown keys and clamps each parameter into
`EASING_BOUNDS`. Rounds `count` to an integer. A non-finite number becomes the
type's default.

## `Easing.parse(value)`

```ts
static parse(value: unknown): Easing | null;
```

Reads untrusted JSON, then normalizes like `from`. A missing or invalid field
(a non-finite number, an unknown direction, a value of the wrong kind) takes
the type's default, so `{ "type": "quad" }` reads as an out quad. Returns
`null` when `value` is not an object or its `type` is unknown.

## Changing an easing

```ts
type EasingNumberParameterName =
  | "power" | "overshoot" | "amplitude" | "period"
  | "x1" | "y1" | "x2" | "y2" | "count";

withType(type: EasingType): Easing;
withDirection(direction: EasingDirection): Easing;
withParameter(name: EasingNumberParameterName, value: number): Easing;
withParameter(name: "fromStart", value: boolean): Easing;
```

Each returns a new, normalized easing. `withType` starts from the new type's
defaults and keeps the direction when both types have one. A direction or
parameter the type does not have is ignored.

## `easing.evaluate(t)`

```ts
evaluate(t: number): number;
```

`t` is clamped to `[0, 1]`. `back`, `elastic` and `cubicBezier` may return
values outside `[0, 1]` between the ends.

## Other members

```ts
readonly type: EasingType;
readonly direction: EasingDirection | null; // null for linear, cubicBezier and steps
equals(other: Easing): boolean; // same type and parameters
toJSON(): EasingJSON; // a copy
```

## Constants

```ts
const EASING_TYPES: readonly EasingType[];
const EASING_DIRECTIONS: readonly EasingDirection[];
const EASING_BOUNDS: {
  power: { min: 0.1; max: 10; };
  overshoot: { min: 0; max: 10; };
  amplitude: { min: 1; max: 10; };
  period: { min: 0.05; max: 2; };
  count: { min: 1; max: 100; };
  x: { min: 0; max: 1; }; // bezier x1 and x2
  y: { min: -10; max: 10; }; // bezier y1 and y2
};
```
