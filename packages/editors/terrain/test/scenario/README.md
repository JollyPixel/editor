# Terrain scenario

One headed Playwright test shapes a landscape from the blank offline terrain:
a mesa with a ramp, a terraced hill on a refined chunk, grass and rock, and a
pit. It needs Google Chrome and does not run in CI. The runner and checkpoints
are described in `@jolly-pixel/e2e`.

```bash
$ pnpm --filter @jolly-pixel/editor.terrain test:scenario
$ SCENARIO_FROM=paint pnpm --filter @jolly-pixel/editor.terrain test:scenario
```

The archive is checked at named landmarks, with heights rounded to the metre. A
held brush adds height over time, so chapters hold it until a height or colour
is reached instead of for a number of frames.

Brush settings are kept in the browser, not in the archive: a chapter sets the
tool options it needs, so it can be resumed.

## Not covered yet

Brackets name the deleted e2e spec that covered each item.

- Peers: a second browser context that sees a stroke while it runs, its commit,
  its undo, and a replaced texture (`collaboration`, `paint`, `materials`).
  Needs an online scenario, which the runner cannot open yet. The sync itself is
  unit tested in `@jolly-pixel/asset.terrain`.
- Streaming: ground past the stream radius drawn from the overview, and its
  colour after a far paint (`streaming`, `paint`). Needs a terrain larger than
  a scenario can build by hand.
- Seams: no gap between LoD levels or around a refined chunk (`lodSeams`,
  `tiers`). The chapter screenshots show the refined chunk, but nobody compares
  them.
- Ramp: Alt cancels a drag and Ctrl+wheel keeps it (`ramp`).
- Holes: filling a cut with Ctrl (`holes`).
- Points of interest: the tint on their chunks (`poi`).
- Smooth tool, overlays, splat masks and RAW heightmaps.
