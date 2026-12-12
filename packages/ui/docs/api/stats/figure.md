# `jolly-figure`

`jolly-figure` shows one value large under its label, such as a metric in a
readout.

```ts
import "@jolly-pixel/ui/elements/figure";

const figure = document.createElement("jolly-figure");
figure.label = "Draw calls";
figure.value = "128";
figure.hint = "Draw calls of the last frame";
document.body.append(figure);
```

## Properties

```ts
interface FigureElement {
  label: string; // attribute label, default ""
  value: string; // attribute value, already formatted, default ""
  hint: string; // attribute hint, default ""
}
```

- A non-empty `hint` adds an info icon after the label and is the figure's
  tooltip.

## Styling

- `--jolly-figure-ink`: value colour, default `--jolly-text`.
- `--jolly-figure-size`: value font size, default `--jolly-font-size` + 3px.
- Parts: `label`, `value`.
