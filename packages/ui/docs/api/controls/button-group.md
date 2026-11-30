# `jolly-button-group`

`jolly-button-group` edits one value through a segmented row, a grid of
buttons, a grid of tiles or a strip of tabs. It implements the
[shared field API](../field/shared-field-api.md).

```ts
const field = document.querySelector("jolly-button-group");
field.options = [
  { value: "move", label: "Move", icon: "drag" },
  { value: "paint", label: "Paint" }
];
field.value = "move";
```

## Properties

```ts
interface ButtonGroup<T> {
  options: JollyOption<T>[]; // property only
  layout: "segmented" | "grid" | "tiles" | "strip"; // default "segmented"
  columns: number; // 0 lets the grid choose
  iconOnly: boolean; // attribute icon-only
}
```

## Behaviour

- One tab stop. Arrow keys move between enabled options.
- A selection emits `jolly-change`.
- An option `icon` renders a [registered icon](../icon/registry.md) before the
  label. Each segment shows its label as a tooltip.
- `iconOnly` hides the labels visually. They still name the segments.
- The radio group is named by `label`, or by the element's `aria-label` when
  the label is empty.

```html
<jolly-button-group icon-only aria-label="Tool"></jolly-button-group>
```

## Tiles

The `tiles` layout stacks each option's icon over its label, with the
option's `caption` on a muted line below. Other layouts ignore `caption`.

```ts
field.layout = "tiles";
field.options = [
  { value: "web", label: "Web", icon: "web", caption: "Static server" },
  { value: "desktop", label: "Desktop", icon: "desktop", caption: "Coming soon", disabled: true }
];
```

- `--jolly-button-group-tile-size` sets the smallest tile width and height,
  default `96px`.
- `--jolly-button-group-tile-icon-size` sets the icon size, default `40px`.

## Strip

The `strip` layout draws no background behind its options. Each option keeps
its natural width, and the row wraps when it runs out of room. The selected
option is underlined in `--jolly-accent-fill`; the others are dimmed until
hovered or focused. It suits a row of full-colour icons, such as a filter
above a list.

```html
<jolly-button-group layout="strip" icon-only aria-label="Kind"></jolly-button-group>
```
