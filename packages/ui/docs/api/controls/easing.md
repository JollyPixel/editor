# `jolly-easing`

`jolly-easing` shows a small curve and the easing's name, and opens an
anchored [easing editor](./easing-editor.md) on click. It implements the
[shared field API](../field/shared-field-api.md).

```ts
import "@jolly-pixel/ui/elements/easing";

const field = document.createElement("jolly-easing");
field.label = "Ease";
field.value = { type: "quad", direction: "out" };
```

## Properties

```ts
interface Easing {
  value: EasingJSON; // default cubicBezier(0.42, 0, 0.58, 1)
  default: EasingJSON | undefined;
}
```

`EasingJSON` comes from `@jolly-pixel/math`, which also evaluates the curve at
runtime.

- Editor movement emits `jolly-input`, release or a committed field emits
  `jolly-change`.
- Values compare by content, so a new object with the same parameters is not
  a change.
- Escape restores the value from when the editor opened.
- A readonly field still opens the editor, read only.
