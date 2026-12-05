# FrameRate

How often a `RuntimeCore` renders. Pass it as the `frameRate` option; it is
the only place the render cap is set at construction.

```ts
import { FrameRate, RuntimeCore } from "@jolly-pixel/runtime";

const runtime = new RuntimeCore(canvas, backend, {
  frameRate: FrameRate.display()
});
```

## Modes

```ts
FrameRate.adaptive(): FrameRate;
FrameRate.display(): FrameRate;
FrameRate.capped(maxFps: number): FrameRate;
```

- `adaptive()`, the default: renders at the display rate. Once `load()` has
  finished, a `FrameRateGovernor` from `@jolly-pixel/loop` watches every frame.
  While a quarter of the frames rendered in 2 s miss their refresh, it halves
  `loop.scheduler.maxFps`, then tries the full rate again after 5 s.
- `display()`: renders at the display rate and never halves. For benchmarks and
  demos that must show what the machine does at full rate.
- `capped(maxFps)`: renders at most `maxFps` frames per second and never
  halves. Throws `RangeError` unless `maxFps` is a finite number above 0.

Frames still come from the display refresh: no mode renders faster than it.
`fixedFps`, in the `loop` option, sets the simulation rate on its own.

## Properties

```ts
interface FrameRate {
  readonly mode: "adaptive" | "display" | "capped";
  /** `Infinity` unless capped. */
  readonly maxFps: number;
}
```

A `FrameRate` is frozen.

## The governor

`runtime.governor` is the `FrameRateGovernor` of an adaptive runtime, created
with it, and `null` otherwise. Listen to its `change` event to learn when it
halves or restores the rate:

```ts
runtime.governor?.on("change", ({ halved, maxFps }) => {
  console.info(`rendering at ${maxFps} fps, halved: ${halved}`);
});
```

It ignores frames until `load()` resolves, so frames missed behind the loading
screen never halve the rate. A runtime started with `start()` alone is never
halved.
