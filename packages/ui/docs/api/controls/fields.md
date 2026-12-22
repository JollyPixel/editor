# Field controls

Each element edits one value in a labelled row. They all implement the
[shared field API](../field/shared-field-api.md): `label`, `value`, `default`,
`disabled`, `jolly-input` and `jolly-change`.

```html
<jolly-text label="Name"></jolly-text>
<jolly-slider label="Opacity" max="1" step="0.01"></jolly-slider>
<jolly-checkbox label="Visible"></jolly-checkbox>
```

`value` below also accepts [`Mixed`](../field/shared-field-api.md#mixed-values).

## `jolly-text`

```ts
interface Text {
  value: string; // default ""
  placeholder: string;
  suggestions: readonly string[]; // property only, autocomplete list

  select(): void; // focuses the input and selects its text
}
```

Emits `jolly-input` on each keystroke, `jolly-change` on Enter or blur.

## `jolly-number`

```ts
interface NumberField {
  value: number; // default 0
  step: number; // default 1
  min: number; // default -Infinity
  max: number; // default Infinity
  unit: string; // suffix such as "ms", not part of the value
  noSteppers: boolean; // attribute no-steppers, hides the arrows
}
```

- Accepts expressions such as `2 * (3 + 1)`. `1,5` reads as `1.5`.
- Arrow keys and the left edge of the input change the value by `step`. Shift
  multiplies the step by ten, Alt divides it by ten.

## `jolly-slider`

```ts
interface Slider {
  value: number; // default 0
  step: number; // default 1
  min: number; // default 0
  max: number; // default 100
  orientation: "horizontal" | "vertical"; // default "horizontal"
}
```

- `--jolly-slider-length`: height of a vertical slider, default `120px`.

## `jolly-spin-slider`

A slider inside a number input, for a narrow column. Same `value`, `step`,
`min` and `max` as `jolly-slider`. Drag to change the value, click to type.

## `jolly-range`

```ts
interface Range {
  value: Interval; // default { from: 0, to: 100 }
  step: number; // default 1
  min: number; // default 0
  max: number; // default 100
}
```

The endpoints cannot cross.

## `jolly-checkbox`

```ts
interface Checkbox {
  value: boolean;
  clickableBackground: boolean; // attribute clickable-background
}
```

## `jolly-toggle`

A switch with its label inside the box, for several toggles on one line.

```ts
interface Toggle {
  value: boolean; // default false
  icon?: IconName;
}
```

## `jolly-select`

```ts
const field = document.querySelector("jolly-select");
field.options = [
  { value: "nearest", label: "Nearest" },
  { value: "linear", label: "Linear", disabled: true }
];
field.value = "nearest";
```

```ts
interface Select<T> {
  options: JollyOption<T>[]; // property only
  layout: "list" | "grid"; // default "list"
  columns: number; // grid tiles per row, default 4
}

interface JollyOption<T> {
  value: T;
  label: string;
  disabled?: boolean;
  icon?: IconName;
  caption?: string; // jolly-button-group tiles only
  group?: string; // jolly-select only, for consecutive options
}
```

- The `grid` layout opens a popover of icon tiles. Moving over a tile emits
  `jolly-input`, so the host can preview it. Closing without a pick emits
  `jolly-input` with the current value.
- `--jolly-select-tile-size`: default `40px`.

## `jolly-button-group`

Same `options` as `jolly-select`, always visible.

```ts
interface ButtonGroup<T> {
  options: JollyOption<T>[]; // property only
  // default "segmented"
  layout: "segmented" | "grid" | "tiles" | "strip";
  columns: number; // 0 lets the grid choose
  iconOnly: boolean; // attribute icon-only
}
```

- `tiles` stacks the icon over the label and the `caption`.
- `strip` is a row without background, for a filter of full-colour icons.
- Without a `label`, set `aria-label`.
- `--jolly-button-group-tile-size`: default `96px`.
- `--jolly-button-group-tile-icon-size`: default `40px`.

## `jolly-flags`

Edits an unsigned 32-bit mask, one named option per bit. For many bits, use
[`jolly-layer-grid`](./layer-grid.md).

```ts
const field = document.querySelector("jolly-flags");
field.options = [
  { value: 1, label: "Default" },
  { value: 2, label: "Player" },
  { value: 4, label: "Terrain" }
];
field.value = 5;
```

## `jolly-property-row`

Aligns your own content with the fields. It has no value and no field events.

```html
<jolly-property-row label="Export">
  <jolly-button>PNG</jolly-button>
</jolly-property-row>
```

It takes the `label`, `description`, `align`, `labelPosition`, `stackBelow` and
`descriptionDisplay` of a [field](../field/shared-field-api.md#properties).

## `jolly-separator`

```html
<jolly-separator label="Layer">
  <jolly-button slot="actions" icon="plus" icon-only label="Add">
  </jolly-button>
</jolly-separator>
```

```ts
interface Separator {
  label: string;
  description: string; // muted line under the rule
}
```
