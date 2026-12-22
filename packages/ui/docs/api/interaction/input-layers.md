# Input helpers

## `inputLayers`

Tells which key presses belong to the UI. An open dialog, menu or field popover
holds a layer, and claims every `keydown` and `keypress`. Hover flyouts hold
none.

Keep viewport shortcuts quiet while one is open:

```ts
import { inputLayers } from "@jolly-pixel/ui";

// With @jolly-pixel/controls
const dispose = input.keyboard.addGuard(inputLayers);

// With a plain listener
window.addEventListener("keydown", (event) => {
  if (!inputLayers.blocks(event)) {
    shortcuts.handle(event);
  }
});
```

```ts
interface InputLayers {
  readonly open: boolean;
  blocks(event: Event): boolean;
  push(options?: { dismiss?: () => boolean; }): () => void;
  // Closes every layer. False when one refused.
  dismissAll(): boolean;
  // Called when the first layer opens.
  onEngage(listener: () => void): () => void;
}
```

For an overlay of your own, push a layer when it opens and call the returned
function when it closes:

```ts
show(): void {
  if (!inputLayers.dismissAll()) {
    return;
  }

  this.panel.hidden = false;
  this.#release = inputLayers.push({
    dismiss: () => {
      this.hide();

      return true;
    }
  });
}
```

A layer without `dismiss` cannot be closed by `dismissAll()`.

## `startPointerDragSession`

Runs one pointer drag, from press to release or cancel.

```ts
startPointerDragSession({
  element,
  event, // the pointerdown
  threshold: 3,
  onMove: (clientX, clientY) => preview(clientX, clientY),
  onFinish: (result) => {
    if (result === "commit") {
      commit();
    }
  }
});
```

```ts
interface PointerDragSessionOptions {
  element: HTMLElement;
  event: PointerEvent;
  threshold?: number; // px before the drag starts, default 0
  documentClass?: string; // set on the document while dragging
  elementAttribute?: string; // set on element while dragging
  suppressClick?: boolean; // ignore the click after a drag
  onStart?(): void;
  onMove(
    clientX: number,
    clientY: number,
    event: PointerEvent
  ): void;
  onFinish(
    result: "commit" | "cancel",
    started: boolean,
    event: PointerEvent | null
  ): void;
}
```

It returns a handle with `cancel()`. Escape cancels too.

## Overflow titles

Truncated labels show their full text as a tooltip. Set `overflow-title="off"`
on an element to turn it off below it, and `"on"` to turn it back on.

For a label you render yourself:

```ts
html`
  <span class="label" @pointerenter=${revealOverflowTitle}>
    ${name}
  </span>
`;
```

`syncOverflowTitle(element)` does the same outside an event.
