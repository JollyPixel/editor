# @jolly-pixel/loop: ROADMAP

## Adapting to throttled and overloaded machines

On battery, frames often arrive at 30 Hz: Chrome's Energy Saver, a GPU driver
power mode (NVIDIA Battery Boost) or a display that lowers its refresh rate.
The loop now tells this apart from an overload. Nothing uses it yet.

Done (2026-12-09):

- [x] `FrameRateGovernor` `minFps`, 30 by default: a 30 Hz cap no longer
      halves to 15 fps.
- [x] [`FrameCadence`](./docs/framecadence.md) reports `"display"`,
      `"throttled"` or `"overloaded"` from each `FrameSchedule` and a frame
      cost.

The rest is outside this package: the loop stays free of platform APIs.

### Platform hints

Timestamps cannot see a cap that is on from the first frame, nor why frames
slow down. These signals can, where they exist:

- [ ] Electron (`@jolly-pixel/desktop`): `screen.getPrimaryDisplay()
      .displayFrequency` for `FrameCadence.displayFps`, updated on
      `display-metrics-changed` or when the window changes screen.
      `powerMonitor`: `on-battery` / `on-ac`, `isOnBatteryPower()`,
      `speed-limit-change` (Windows, macOS), `thermal-state-change` (macOS).
      Exposed to pages through the preload.
- [ ] Browsers: `PressureObserver` (Compute Pressure, Chromium), `"cpu"`
      source, `nominal` to `critical`, heat included.
      `navigator.getBattery()` (Chromium only): charging or not; it does not
      say whether Energy Saver is on.
- [ ] Gather them in one runtime object (name to find) that hosts and the
      player read, with a fallback to nothing when an API is missing.

### Wiring

- [ ] Create a `FrameCadence` in `RuntimeCore` next to the governor and feed
      it the frame cost: CPU time from `stats.begin()`/`end()`, and the larger
      of it and `gpuTime` when `trackTimestamp` is on.
- [ ] Decide whether `gpuTime` must be on for the cadence to be trusted. CPU
      time alone reads GPU-bound frames as `"throttled"`.
- [ ] Editors render on demand: check the cadence across sleeps and wakes
      (`skipGap()` gives a zero delta, ignored by `RefreshPeriod`).

### What adapts

Ordered by expected gain. None of them pauses the renderer or shortens
`idleDelay`: collaborators' edits must keep drawing, and sleeping too early
felt bad.

- [ ] Lower the pixel ratio while the camera moves, back to full when it
      stops. Editors are GPU-bound at 2x (56-58 fps orbiting in the
      2026-12-09 perf report).
- [ ] A lower quality level on `"overloaded"` or high pressure: MSAA, shadow
      map size, post-processing, ambient occlusion.
- [ ] On battery, cap at 30 fps on purpose: an even 30 fps looks smoother than
      a rate jumping between 40 and 60, and draws less power.
- [ ] A smaller `FrameBudget` for background work (meshing, thumbnails) under
      pressure.
- [ ] Studio: a small badge such as "30 fps · energy saver" while throttled,
      so the slowdown has a visible cause.

### Open questions

- [ ] Who decides: each editor, the runtime with per-editor quality levels,
      or a project setting next to the `loop` section?
- [ ] Can the user turn adaptation off, per project or per device?
- [ ] How far apart may two levels be before switching shows as a pop?
- [ ] Measure first: open, orbit and idle on battery against the charger with
      `perf:open` and `steady`, before choosing levels.
