# Easing

## `jolly-easing`

Shows a curve and opens an editor. It implements the
[shared field API](../field/shared-field-api.md).

```ts
import "@jolly-pixel/ui/elements/easing";

const field = document.createElement("jolly-easing");
field.label = "Ease";
field.value = { type: "quad", direction: "out" };
```

`value` is an `EasingJSON` from `@jolly-pixel/math`, by default
`cubicBezier(0.42, 0, 0.58, 1)`.

## `jolly-easing-editor`

The editor on its own, without a field row. It does not write `value` itself:
set it from the events.

```ts
interface EasingEditor {
  value: EasingJSON;
  disabled: boolean;
  readonly: boolean;
}

interface EasingEditorEvents {
  "jolly-input": { value: EasingJSON; };
  "jolly-change": { value: EasingJSON; };
}
```
