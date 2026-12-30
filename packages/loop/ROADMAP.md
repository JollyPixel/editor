# @jolly-pixel/loop: ROADMAP

## Adapting to throttled and overloaded machines

On battery, frames often arrive at 30 Hz: Chrome's Energy Saver, a GPU driver
power mode (NVIDIA Battery Boost) or a display that lowers its refresh rate.
[`FrameCadence`](./docs/internals/framecadence.md) tells this apart from an overload,
and the runtime exposes it as `runtime.cadence`.

The rest is outside this package: the loop stays free of platform APIs.
Each adaptation is a per-user setting in the studio's Viewport settings, and
nothing adapts on `"throttled"` alone: without `gpuTime`, a GPU-bound machine
reads as throttled.

### Platform hints

Timestamps cannot see a cap that is on from the first frame, nor why frames
slow down. These signals can, where they exist:

- [ ] Electron (`@jolly-pixel/desktop`): `screen.getPrimaryDisplay()
      .displayFrequency` for `FrameCadence.displayFps`, updated on
      `display-metrics-changed` or when the window changes screen.
      `powerMonitor`: `speed-limit-change` (Windows, macOS),
      `thermal-state-change` (macOS). Exposed to pages through the preload.
- [ ] Browsers: `PressureObserver` (Compute Pressure, Chromium), `"cpu"`
      source, `nominal` to `critical`, heat included.
- [ ] Gather them, with the editor host's `BatteryPower`, in one runtime
      object (name to find) that hosts and the player read, with a fallback
      to nothing when an API is missing.

### Wiring

- [ ] Editors render on demand: check the cadence across sleeps and wakes
      (`skipGap()` gives a zero delta, ignored by `RefreshPeriod`).

### What adapts

Ordered by expected gain. None of them pauses the renderer or shortens
`idleDelay`: collaborators' edits must keep drawing, and sleeping too early
felt bad.

- [ ] Lower the pixel ratio while the camera moves, back to full when it
      stops. Editors are GPU-bound at 2x (56-58 fps orbiting in the
      2026-12-09 perf report). Planned as a Viewport setting: Off, When slow
      (any state but `"display"`, so a GPU-bound machine read as throttled
      counts) or Always. First A/B `perf:open --scale 2` while orbiting:
      `setPixelRatio` reallocates the canvas and render targets, which may
      hitch each time the camera starts or stops.
- [ ] A lower quality level on `"overloaded"` or high pressure: MSAA, shadow
      map size, post-processing, ambient occlusion.
- [ ] A smaller `FrameBudget` for background work (meshing, thumbnails) under
      pressure.
- [ ] Play: one Debug-tab message when the game turns `"throttled"`. Games
      keep their project `loop` section; energy saving is editors only for
      now.

### Open questions

- [ ] Who decides quality levels: each editor, the runtime with per-editor
      levels, or a project setting next to the `loop` section?
- [ ] How far apart may two levels be before switching shows as a pop?
- [ ] Measure first: open, orbit and idle on battery against the charger with
      `perf:open` and `steady`, before choosing levels.
