# `jolly-easing-editor`

`jolly-easing-editor` is a standalone easing editor: a curve graph, a type
select, a direction select and one field per parameter. It does not use the
shared field row.

```ts
import "@jolly-pixel/ui/elements/easing-editor";

const editor = document.createElement("jolly-easing-editor");
editor.value = { type: "cubicBezier", x1: 0.45, y1: 0, x2: 0.55, y2: 1 };
```

## Properties

```ts
interface EasingEditor {
  value: EasingJSON; // default cubicBezier(0.42, 0, 0.58, 1)
  disabled: boolean;
  readonly: boolean;
}
```

## Events

```ts
interface EasingEditorEvents {
  "jolly-input": { value: EasingJSON; }; // handle drag or parameter scrub
  "jolly-change": { value: EasingJSON; }; // release, or a committed field
}
```

The editor does not write `value` itself: the host sets it from the events.

`focus()` moves focus to the first bezier handle, or to the editor itself.

## Graph

- The vertical range covers 0 to 1 plus a quarter on each side, and grows to
  fit overshooting curves and bezier handles. It stays fixed during a drag.
- `cubicBezier` shows two draggable handles. A handle moves on a 0.01 grid,
  with `x` in `[0, 1]` and `y` in `[-1, 2]`.
- Arrow keys move a focused handle by 0.01, or 0.1 with Shift.

## Parameters

- Changing the type resets the parameters to that type's defaults and keeps
  the direction when both types have one.
- Each parameter field is bounded by `EASING_BOUNDS` from `@jolly-pixel/math`.
