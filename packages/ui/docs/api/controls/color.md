# Colour

## `jolly-color`

A hex field that opens a colour picker. It implements the
[shared field API](../field/shared-field-api.md).

```html
<jolly-color label="Tint" alpha></jolly-color>
```

```ts
interface Color {
  value: string; // lowercase hex
  alpha: boolean; // emit #rrggbbaa

  // Passed to the picker, see below.
  space?: "hsv" | "okhsv" | "okhsl";
  selector?: "square" | "wheel";
  channels?: "hsl" | "oklch";
  harmony?: ColorPickerHarmony;
  discrete?: boolean;
  settings: boolean;
  eyedropper: boolean;
}
```

## `jolly-color-picker`

The picker on its own, without a field row.

```html
<jolly-color-picker value="#4488ff" alpha></jolly-color-picker>
```

```ts
interface ColorPicker {
  value: string; // default "#000000", hex in every space
  alpha: boolean;
  hexInput: boolean; // attribute hex-input, default true
  layout: "stack" | "wide"; // default "stack"
  space?: "hsv" | "okhsv" | "okhsl";
  selector?: "square" | "wheel";
  channels?: "hsl" | "oklch"; // second field column when wide
  harmony?: ColorPickerHarmony; // adds a row of swatches
  discrete?: boolean; // snaps the wheel to steps
  settings: boolean; // button editing the app-wide defaults
  eyedropper: boolean; // hidden where the browser has none
  disabled: boolean;
  readonly: boolean;
}

type ColorPickerHarmony =
  | "none"
  | "complementary"
  | "monochromatic"
  | "analogous"
  | "split-complementary"
  | "triadic"
  | "tetradic"
  | "square";

interface ColorPickerEvents {
  "jolly-input": { value: string; };
  "jolly-change": { value: string; };
  // Right click on a harmony swatch.
  "jolly-secondary": { value: string; };
}
```

- The `wide` layout fills the height of its host: give it one.
- `okhsv` and `okhsl` make equal steps look equal.

### App-wide defaults

A picker property left unset follows preferences shared by the page:

```ts
interface ColorPickerPreferences {
  space: "hsv" | "okhsv" | "okhsl"; // default "hsv"
  selector: "square" | "wheel"; // default "square"
  channels: "hsl" | "oklch"; // default "hsl"
  harmony: ColorPickerHarmony; // default "none"
  discrete: boolean; // default false
}
```

`ColorPicker.configure(patch)` changes them in memory.
`ColorPicker.follow(source)` reads and writes your own store instead, and
returns a function that stops:

```ts
import { ColorPicker } from "@jolly-pixel/ui/elements/color-picker";

const release = ColorPicker.follow({
  values: () => store.read("color-picker"),
  update: (patch) => store.write("color-picker", patch),
  watch: (listener) => store.subscribe("color-picker", listener)
});
```

`@jolly-pixel/ui/color-picker` exports `COLOR_PICKER_DEFAULTS`,
`COLOR_PICKER_OPTIONS` (the choices with their labels) and the types without
loading an element, for a settings page or code without a DOM.

### Styling

For the `wide` layout:

- `--jolly-picker-area-max-width`: default `280px`.
- `--jolly-picker-fields-display`: `none` hides the channel rows.
- `--jolly-picker-channels-display`: `none` hides the whole fields column.
- `--jolly-picker-channels-align`
