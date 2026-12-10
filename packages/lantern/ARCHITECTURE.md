# Lantern architecture

Two entries:

- `@jolly-pixel/lantern`: `Tour`, `TargetPath`, `TourRun`, `Welcome`, `LanternSeen`, `Lantern`. No
  Lit.
- `@jolly-pixel/lantern/element`: the Lit `jolly-lantern` overlay and `jolly-lantern-welcome` dialog.

The element imports the root, never the reverse, so tour declarations and the step machine run
under `node --test`. The one exception is `LazyLanternElement`, which loads the element with a
dynamic `import()` on its first run, so importing the root still loads no Lit.

```mermaid
flowchart TB
    Editor["editor mount"] -->|"register"| Lantern
    Editor -->|"greet"| Lantern
    Lantern -->|"start"| Run["TourRun"]
    Lantern -->|"present(run)"| Element["jolly-lantern"]
    Lantern -->|"presentWelcome"| Welcome["jolly-lantern-welcome"]
    Run -. "step, end" .-> Element
    Element -->|"next, back, skip"| Run
    Lantern --> Seen["LanternSeen"]
```

- `tour/`: `Tour` parses `TourStepOptions` into frozen `TourStep`s with a `zod/mini` schema, whose
  issue path becomes `TourDefinitionError.field`; `parseBody` splits body text. In `TourRun`, one
  promise chain orders `enter`, cleanups and calls made while `enter` is pending. `TargetSeek` holds
  one step's search for its target: the one-second wait, the single warning, the late find.
- `welcome/`: `Welcome` parses its paths with the same `zod/mini` helpers as `Tour`
  (`definition.ts`). `Lantern` keeps the greeted welcome, reads the chosen path back from
  `LanternSeen` on every `start` to compute the run's follow-up, and blocks `offer` until a path is
  chosen.
- `LanternSeen`: per tour id the seen and suggested versions, per welcome id the chosen path, and
  the muted flag, through a `StorageAdapter`.
- `element/`: `TargetTracker` calls `run.seek` each animation frame and measures what it finds,
  through a pane's `chromeElement`. `spotlight/SpotlightPlacement` turns that frame into the hole
  and the card position and paints the scrim, ring and card; the element repaints only when the new
  placement differs from the last one. `StepInput` holds the keys and the `inputLayers` layer of a
  passive step.
- The hole is a `clip-path` with the `evenodd` rule because `clip-path` also clips hit testing.
  Passive steps add a transparent shield over the hole.
