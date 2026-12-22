# Bindings

`addBinding(object, key, options?)` creates a field for `object[key]` and
writes edits back into it.

```ts
pane
  .addBinding(settings, "opacity", { min: 0, max: 1, step: 0.01 })
  .on("change", ({ value, last }) => {
    preview.opacity = value;
    if (last) {
      saveSettings(settings);
    }
  });
```

`addBindings(object, fields, onChange?)` adds one field per key, and returns
the builders under the same keys:

```ts
const { width } = folder.addBindings(outline, {
  color: { label: "Color" },
  width: { label: "Width", min: 1, max: 10, step: 1 }
}, () => rebuild());

width.hidden = true;
```

## Builder

```ts
interface FacadeBinding<TObject, TKey> extends FacadeItem {
  on(
    name: "change",
    handler: (event: BindingChangeEvent<TObject[TKey]>) => void
  ): this;
  refresh(): void; // reads object[key] again
}

interface BindingChangeEvent<TValue> {
  value: TValue;
  last: boolean; // true for a committed edit
}
```

- The object is updated before the handler runs.
- Vectors are written axis by axis, so a `THREE.Vector3` keeps its identity.
- Call `refresh()` after changing the object yourself.

## Options

```ts
interface BindingOptions<TValue> extends FieldLayoutOptions {
  label?: string; // default: the property key
  align?: "start" | "end";
  path?: string; // field lock path
  view?: DispatchView; // see below

  // Numbers, ranges and vectors
  min?: number;
  max?: number;
  step?: number;

  // Choices
  options?: Record<string, TValue>; // label to value
  layout?: "segmented" | "grid" | "tiles" | "strip";
  columns?: number;

  // Colours
  alpha?: boolean;

  // Vectors
  axes?: "xy" | "xz" | "yz";
  axisLabels?: Record<string, string>;
  axisStyle?: AxisStyle;

  // jolly-layer-grid
  count?: number;
  mode?: "mask" | "index";
  start?: number;
  names?: Record<number, string>;
}
```

## Control selection

The value picks the control, and `view` changes it:

- With `options`: `jolly-select`. `"buttons"` gives `jolly-button-group`,
  `"flags"` gives `jolly-flags`.
- Boolean: `jolly-checkbox`. `"toggle"` gives `jolly-toggle`.
- Number: `jolly-number`, or `jolly-slider` with `min` and `max`. `"spin"` gives
  `jolly-spin-slider`, `"layers"` gives `jolly-layer-grid`.
- String: `jolly-text`, or `jolly-color` for a six- or eight-digit hex.
- `{ from, to }`: `jolly-range`.
- Easing object: `jolly-easing`.
- Two axes: `jolly-vector2`. `"point2d"` gives `jolly-point2d`.
- `{ x, y, z }`: `jolly-vector3`.
- `{ x, y, z, w }`: `jolly-vector4`. `"quaternion"` gives `jolly-quaternion`.

Other values, `null` and `undefined` included, throw a `TypeError`.
