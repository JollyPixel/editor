# @jolly-pixel/profiler

Metric recording and performance captures for JollyPixel runtimes, without the DOM

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/profiler
# or
$ yarn add @jolly-pixel/profiler
```

## 👀 Usage example

```ts
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";

const stats = new StatsRecorder();
stats.addMetric({
  id: "calls",
  label: "draw calls",
  group: "Renderer",
  unit: "count",
  sample: () => renderer.info.render.drawCalls
});

const captures = new CaptureRecorder(stats);
captures.start();

function frame(): void {
  stats.begin();
  renderer.render(scene, camera);
  stats.end();
  requestAnimationFrame(frame);
}
```

`@jolly-pixel/runtime` owns one `StatsRecorder` as `runtime.stats` and shows
it in its HUD and profiler. `jolly-stats` and `jolly-stats-board` from
`@jolly-pixel/ui` display a recorder in any page.

## 📚 API

- [StatsRecorder](./docs/stats-recorder.md): frame timing and metric history
- [Metric definitions](./docs/metric-definition.md): units, aggregation, graph ranges, groups and `MetricSource`
- [Captures](./docs/capture.md): `CaptureRecorder`, `Capture` and the Chrome trace export
- [Reading captures](./docs/reading-captures.md): what summaries, metrics and comparisons mean

## ✨ Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Once you have finished your development, check that the tests (and linter) are still good by running the following script:

```bash
$ pnpm run test
$ pnpm run lint
```

`bench/stats.bench.ts` times the recorder's per-frame calls; run it with
`node bench/stats.bench.ts`.

> [!CAUTION]
> In case you introduce a new feature or fix a bug, make sure to include tests for it as well.

## 📃 License

MIT

<!-- Reference-style links for DRYness -->

[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[contributing]: ../../CONTRIBUTING.md
