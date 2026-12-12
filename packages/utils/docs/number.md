# Numbers

## `clamp()`

```ts
function clamp(value: number, min: number, max: number): number;
```

`value` limited to `[min, max]`. When `min > max`, the result is `max`.

## `wrap()`

```ts
function wrap(value: number, length: number): number;
```

`value` wrapped into `[0, length)`. Unlike `%`, a negative `value` lands at the
end of the range, which suits cyclic indices and angles.

```ts
import { wrap } from "@jolly-pixel/utils";

wrap(-1, 4);     // 3
wrap(-90, 360);  // 270
```

## `roundTo()`

```ts
function roundTo(value: number, decimals: number): number;
```

`value` rounded to `decimals` digits after the point, with ties rounded away
from zero, so `roundTo(-x, d)` is always `-roundTo(x, d)`. It never returns
`-0`, so a rounded value compares and serializes like `0`.

```ts
import { roundTo } from "@jolly-pixel/utils";

roundTo(0.1 + 0.2, 6);  // 0.3
roundTo(-0.125, 2);     // -0.13
roundTo(-0.0001, 2);    // 0
```

## `formatBytes()`

```ts
function formatBytes(bytes: number): string;
```

A byte count in binary steps of 1024: `B`, `KiB`, `MiB`, `GiB`, `TiB`. Bytes
are rounded to a whole number; larger units keep at most one decimal and drop
a trailing `.0`.

```ts
import { formatBytes } from "@jolly-pixel/utils";

formatBytes(1023.4);            // "1023 B"
formatBytes(1536);              // "1.5 KiB"
formatBytes(12 * 1024 * 1024);  // "12 MiB"
```

## `formatCount()`

```ts
function formatCount(value: number, singular?: string, plural?: string): string;
```

`value` rounded, with `en-US` grouping. With `singular`, followed by the unit;
`plural` defaults to `singular` plus `s`.

```ts
import { formatCount } from "@jolly-pixel/utils";

formatCount(1234.6);                  // "1,235"
formatCount(1, "voxel");              // "1 voxel"
formatCount(2, "person", "people");   // "2 people"
```

## `formatInteger()`

```ts
function formatInteger(value: number): string;
```

`value` rounded, without grouping: `formatInteger(1234.6)` is `"1235"`.

## `formatDecimal()`

```ts
function formatDecimal(value: number, decimals?: number): string;
```

Fixed-point, one decimal by default: `formatDecimal(4)` is `"4.0"`.

## `formatMilliseconds()` and `formatPercent()`

```ts
function formatMilliseconds(value: number): string;
function formatPercent(value: number): string;
```

One decimal and the unit: `"16.7 ms"`, `"33.3 %"`.

## `formatClock()`

```ts
function formatClock(milliseconds: number): string;
```

Whole minutes and seconds, rounded down, for an elapsed time: `"0:07"`,
`"12:30"`. Negative values read `"0:00"`; minutes do not roll over into hours.
