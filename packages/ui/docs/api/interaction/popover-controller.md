# `PopoverController`

Places a native popover next to an anchor, and keeps it there while open.

```ts
import { PopoverController } from "@jolly-pixel/ui";

#popup = new PopoverController(this, {
  anchor: () => this._button,
  popover: () => this._panel
});

this.#popup.show();
```

## Options

```ts
interface PopoverControllerOptions {
  anchor: () => HTMLElement | AnchorRect | null;
  popover: () => HTMLElement | null;
  // Rectangle to place against instead of the anchor.
  placeAgainst?: () => AnchorRect | null;

  // Each also accepts a function.
  gap?: number; // px, default 4
  side?: "above" | "below" | "left" | "right";
  align?: "start" | "center" | "end"; // default "start"

  openOnHover?: { delay?: number; }; // ms, default 200
  closeOnHoverLeave?: {
    delay?: number; // ms, default 200
    keepWhileEditing?: boolean; // stay open while a field has focus
  };
  claimsInput?: boolean; // default true, holds an input layer

  onOpen?: (cause: "hover" | "invoke") => void;
  onPin?: () => void; // a click kept a hover-opened popover open
  onClose?: () => void;
  onReposition?: () => void;
  onCancel?: (event: KeyboardEvent) => void; // Escape
}
```

## Members

- `open`, `show()`, `hide()`, `reposition()`
- `onPointerEnter`, `onPointerLeave`, `onBeforeToggle`, `onToggle`: bound
  handlers.

## Hover

Bind the handlers to the trigger and the popover:

```ts
html`
  <button
    popovertarget="options"
    @pointerenter=${popup.onPointerEnter}
    @pointerleave=${popup.onPointerLeave}
  >Options</button>
  <div
    id="options"
    popover
    @pointerenter=${popup.onPointerEnter}
    @pointerleave=${popup.onPointerLeave}
    @beforetoggle=${popup.onBeforeToggle}
    @toggle=${popup.onToggle}
  >...</div>
`;
```

Move focus into the popover only when `onOpen` gets `"invoke"`, and from
`onPin`.
