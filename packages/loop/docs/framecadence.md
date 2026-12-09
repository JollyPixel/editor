# FrameCadence

Tells why frames arrive slower than the display: something outside the game
caps them, or the game cannot keep up.

**Use it when** you adapt rendering to the machine. An overload calls for
cheaper frames. A throttle comes from outside (a browser energy saver, a
driver or OS power mode, a slower refresh rate on battery): cheaper frames do
not bring the rate back.

```ts
import { FrameCadence, GameLoop, PerformanceClock } from "@jolly-pixel/loop";

const clock = new PerformanceClock();
const loop = new GameLoop();
const cadence = new FrameCadence(loop.scheduler);
let costMs = 0;

cadence.on("change", ({ state, refreshFps, displayFps }) => {
  console.info(`${state}: ${refreshFps.toFixed(0)} of ${displayFps.toFixed(0)}fps`);
});

loop.start({
  frame: (schedule) => cadence.observe(schedule, costMs),
  update: () => {
    const start = clock.now();
    render();
    costMs = clock.now() - start;
  }
});
```

It reads the scheduler and changes nothing.

## Constructor

```ts
new FrameCadence(
  scheduler: FrameScheduler,
  options?: FrameCadenceOptions
);

interface FrameCadenceOptions {
  // Refresh rate of the display, in Hz. null measures it.
  displayFps?: number | null; // null
  // Measurement window, in ms.
  window?: number; // 2000
  // Share of rendered frames that must miss within one window. In (0, 1].
  missRatio?: number; // 0.25
  // Share of the render interval a rendered frame may fill on average. In (0, 1].
  loadRatio?: number; // 0.8
}
```

Throws `RangeError` when an option is out of range.

## Methods

### `observe(schedule: FrameSchedule, costMs: number): void`

Call it once per frame with the scheduler's `FrameSchedule` and the time, in
ms, the latest rendered frame took to compute and draw. It does nothing until
`scheduler.refreshPeriod` is known.

### `reset(): void`

Goes back to `"display"` without emitting `change`, and forgets the measured
display rate. Call it when the game moves to another screen.

## Properties

```ts
type FrameCadenceState = "display" | "throttled" | "overloaded";

interface FrameCadence {
  readonly state: FrameCadenceState;
  // null goes back to the measured rate. Throws RangeError when not a
  // finite number > 0 or null.
  displayFps: number | null;
}
```

## Events

```ts
type FrameCadenceEvents = {
  change: (payload: {
    state: FrameCadenceState;
    refreshFps: number;
    displayFps: number;
  }) => void;
};
```

## Behavior

- Each `window` of `unscaledDelta` is classified once, and `state` changes
  only when two windows in a row agree.
- `"overloaded"`: `missRatio` of the rendered frames miss their refresh, as in
  [FrameRateGovernor](./framerategovernor.md#behavior), or the average
  `costMs` of rendered frames reaches `loadRatio` of the render interval: the
  refresh period, or `1000 / maxFps` when the cap is slower.
- `"throttled"`: not overloaded, and the frame rate is more than 10% below the
  display rate.
- `"display"`: anything else. A `maxFps` cap is neither a throttle nor an
  overload: frames keep arriving at the display rate, and a frame that fits
  the capped interval is not late.
- `refreshFps` in the payload is the rate frames arrive at, before `maxFps`.
- Without `displayFps`, the display rate is the fastest frame rate measured at
  the end of a window since the last reset.

## Gotchas

- A frame rate capped from the first frame looks like the display rate until
  you set `displayFps`. Browsers do not expose the display rate; Electron does
  through `screen.getPrimaryDisplay().displayFrequency`.
- `costMs` measured on the CPU misses GPU work. A GPU-bound frame delays the
  next frame while its CPU cost stays low, which reads as `"throttled"`. Pass
  the larger of the CPU and GPU times when the GPU time is available.
