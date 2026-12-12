# Reading captures

How to read a capture's summary and a comparison of two captures, such as
the ones a golem's `profile_capture` and `profile_compare` answer.

## What a capture holds

- **Frames**: one duration per rendered frame, in ms. It is the CPU time of
  the frame, from the start of its update to the end of its render
  submission, not the time between two frames: a frame waiting for the
  display does not count. 16.7 ms is the whole budget of a 60 Hz display.
- **Metrics**: one sample per stats flush, every 250 ms. A sample holds the
  value of every metric at that flush, so a 2 s capture has about 8 samples
  per metric whatever the frame rate.
- **Spans**: timed events on tracks. `Passes` holds each render or compute
  pass, with its `kind` and its `gpu` time when measured. `Long frames`
  holds the browser's long animation frames (over 50 ms) and the scripts
  that ran in them. `User Timing` holds the page's `performance.measure()`
  calls.

An editor renders only when something changes, so a capture in an editor
forces every frame: it renders 10 warm-up frames, then the frames asked for,
back to back. The game in Play renders continuously already.

## Summaries

Each metric and the frames summarize as:

- `mean`: the average.
- `p95`: the value 95% of samples are better than. Read it for stutter: a
  good mean with a bad p95 means some frames are much slower than the rest.
- `worst`: the single worst sample.
- `count`: how many samples. Under 5, trust nothing.

`p95` and `worst` look toward the metric's worse direction: the highest
values when `better` is `"lower"`, the lowest when it is `"higher"`.

## Metrics

Frame:

- `fps`: frames per second over the flush. Higher is better; it never
  exceeds the display rate.
- `ms`: average frame CPU time over the flush.
- `worstMs`: slowest frame of the flush.
- `gpuTime`: GPU ms per frame, only when the editor runs with `?gpu-time`.
- `heap`: JavaScript heap in bytes, where the browser reports it.

Draw, memory and resources:

- `calls`: draw calls per frame. Each one costs CPU: fewer is better.
- `renderedTriangles`: triangles drawn per frame.
- `batches`, `batchedMeshes`: batches the scene merged meshes into, and
  the meshes they hold.
- `geometryMemory`, `textureMemory`: GPU memory held by geometries and
  textures.
- `geometries`, `textures`, `programs`: live GPU objects. A count that
  keeps growing between captures is a leak.

Event loop:

- `frameGap`: time between two frames spent outside them: other scripts,
  layout, garbage collection.
- `inputDelay`: delay before the page handled an input event.

Passes:

- `pass:<kind>:<name>`: one per render or compute pass, the higher of its
  CPU and GPU time per frame.

Asset kinds and editors add metrics of their own; each comes with its
`label`, `unit`, `group` and `better`.

## Comparing two captures

A comparison matches the metrics both captures sampled, and the frames.
Each change gives both summaries, `meanChange` and `p95Change` (after minus
before), and `withinNoise`:

- `withinNoise` is `true` when either capture has under 5 samples, when the
  means differ by 2% or less, or when a Mann-Whitney test does not tell the
  two sets of samples apart (p ≥ 0.05). Treat such a change as no change.
- A negative `meanChange` is an improvement when `better` is `"lower"`, a
  regression when it is `"higher"`.

For a fair comparison:

- Change one thing between both captures, and keep the camera, the
  selection, the open panels and the window size the same.
- Capture as many frames both times; more frames make small changes visible
  (at least 120).
- Wait for a change to settle (a loaded texture, a rebuilt mesh) before the
  second capture, or its one-time cost lands in it.
- Capture the first state again at the end. When it differs from the first
  capture, the machine was busy, and the comparison is not to be trusted.

## Reading spans

The slowest spans point at what to look at first. A pass whose GPU time is
much higher than its CPU time is bound by the GPU (fill rate, shaders); a
long frame names the scripts that ran in it, with their source.
