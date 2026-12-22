# Utilities

## `onFieldChange`

Listens to the committed value of a field created by hand, and returns the
unsubscribe.

```ts
import { onFieldChange } from "@jolly-pixel/ui";

const field = document.createElement("jolly-color");
const off = onFieldChange<string>(field, (value) => {
  draft.color = value;
});
```

Pass `"jolly-input"` as third argument to follow the edit in progress.

## `anchoredPosition`

The `{ x, y }` viewport position of a panel placed next to a rectangle.

```ts
import { anchoredPosition } from "@jolly-pixel/ui";

const { x, y } = anchoredPosition({
  anchor: button.getBoundingClientRect(),
  panel: { width: 240, height: 120 },
  viewport: { width: innerWidth, height: innerHeight },
  gap: 8,
  side: "right", // default "below"
  align: "start" // default, or "center" or "end"
});
```

It flips to the other side when the panel does not fit, and stays in the
viewport.

## DOM helpers

- `isButtonElement`, `isInputElement`, `isSelectElement`, `isSlotElement`,
  `isDocumentOrShadowRoot`: type guards.
- `readDetail<T>(event)`: the detail of a `CustomEvent`, else `null`.
