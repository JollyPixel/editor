<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Game loop and frame scheduling

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/loop
# or
$ yarn add @jolly-pixel/loop
```

## 👀 Usage example

A JollyPixel game already runs a loop. Its behaviors reach it as `world.loop`:

```ts
import { Behavior } from "@jolly-pixel/ecs";

export class SlowMotion extends Behavior {
  start() {
    this.actor.world.loop.timeScale = 0.5;
  }
}
```

Create one only without the engine:

```ts
import { GameLoop } from "@jolly-pixel/loop";

const loop = new GameLoop({
  fixedFps: 60,
  maxFps: 144
});

loop.on("panic", ({ droppedMs }) => {
  console.warn(`the frame overran its budget, dropped ${droppedMs}ms`);
});

loop.start({
  fixedUpdate: (fixedDeltaMs, stepIndex) => {
    world.step(
      fixedDeltaMs / 1000,
      stepIndex
    );
  },
  update: (renderDeltaMs, alpha) => {
    renderer.draw(alpha);
  }
});
```

For a host with its own frame pump:

```ts
import { FrameScheduler } from "@jolly-pixel/loop";

const scheduler = new FrameScheduler({
  fixedFps: 60
});

function tick(
  now: number
) {
  const schedule = scheduler.advance(now);

  for (let stepIndex = 0; stepIndex < schedule.steps; stepIndex++) {
    world.step(
      schedule.fixedDelta / 1000,
      stepIndex
    );
  }
  if (schedule.render) {
    renderer.draw(schedule.alpha);
  }
}
```

Tests drive either layer without timers:

```ts
import {
  GameLoop,
  ManualFrameSource
} from "@jolly-pixel/loop";

const source = new ManualFrameSource();
const loop = new GameLoop({
  source
});

loop.start({
  fixedUpdate,
  update
});
source.run([16, 16, 5000, 16]);
```

## 📚 API

- [GameLoop](./docs/gameloop.md): pause, slow down or watch the running game.
- [FrameScheduler](./docs/framescheduler.md): the rates and limits of a loop.
- [Interpolated](./docs/interpolated.md): smooth rendering between two fixed steps.
- [FrameBudget](./docs/framebudget.md): a time limit for optional work inside a frame.
- [Clock](./docs/clock.md): `PerformanceClock` and `ManualClock`, for `FrameBudget` and tests.

### 📦 Internals

For runtimes, editors and pages that run their own loop:

- [FrameSource](./docs/internals/framesource.md): where frames come from.
  - [RequestAnimationFrameSource](./docs/internals/sources/requestanimationframesource.md): browsers, the default.
  - [AnimationLoopFrameSource](./docs/internals/sources/animationloopframesource.md): renderers with `setAnimationLoop()`.
  - [ManualFrameSource](./docs/internals/sources/manualframesource.md): tests and replays.
- [FrameRateGovernor](./docs/internals/framerategovernor.md): render at half rate while frames keep missing their refresh.
- [FrameCadence](./docs/internals/framecadence.md): tell a throttled frame rate from an overloaded one.
- [suspendWhenHidden](./docs/internals/suspendwhenhidden.md): stop a loop while its canvas is off screen.

See [GLOSSARY.md](./GLOSSARY.md) for the timing terms used by the package and
[ROADMAP.md](./ROADMAP.md) for what is left to do.

## 🐌 Lag policy

The loop never tries to catch up on all the time it lost.

- **One huge frame** (tab switch, breakpoint, laptop waking up): the delta is
  clamped to `maxFrameDelta` (250ms by default) and the frame reports
  `clamped: true`.
- **More steps due than one frame allows** (the simulation can't keep up): the
  loop runs `maxStepsPerFrame` steps (5 by default), drops the remaining time
  and reports `panicked: true` with `droppedMs`. The game slows down instead of
  locking up while it catches up.

`GameLoop` emits both cases as `clamp` and `panic` events. The limits are
[FrameScheduler options](./docs/framescheduler.md#options).

## 🧪 Benchmarks

The suites measure `FrameScheduler#advance()`, `GameLoop` callback dispatch,
`Interpolated`, and `FrameBudget`.

```bash
pnpm --filter @jolly-pixel/loop bench
```

Use `-- --list` to inspect the suites. Filtering and measurement rules are
documented by `@jolly-pixel/bench`.

## ✨ Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Once you have finished your development, check that the tests (and linter) are still good by running the following script:

```bash
$ pnpm run test
$ pnpm run lint
```

> [!CAUTION]
> In case you introduce a new feature or fix a bug, make sure to include tests for it as well.

## 📃 License

MIT

<!-- Reference-style links for DRYness -->

[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[emitt]: https://github.com/OpenAlly/npm-packages/tree/main/src/emitt
[contributing]: ../../CONTRIBUTING.md
