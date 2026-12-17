# `PopoverController`

`PopoverController` positions a native popover against an anchor, repositions
it while open and restores focus on close.

```ts
const popup = new PopoverController(this, {
  anchor: () => this._button,
  popover: () => this._panel
});

popup.show();
popup.hide();
```

## Options

```ts
interface PopoverControllerOptions {
  // An element, or a viewport rectangle. A zero-size rectangle is a point.
  anchor: () => HTMLElement | AnchorRect | null;
  popover: () => HTMLElement | null;
  // Rectangle placed against instead of the anchor; null uses the anchor.
  placeAgainst?: () => AnchorRect | null;
  gap?: number | (() => number); // px, default 4, callback runs on each placement
  side?: PopoverSide | (() => PopoverSide); // callback runs on each placement
  align?: AnchorAlign | (() => AnchorAlign); // default "start"
  openOnHover?: { delay?: number; }; // ms, default 200
  closeOnHoverLeave?: {
    delay?: number; // ms, default 200
    keepWhileEditing?: boolean; // default false
  };
  claimsInput?: boolean; // default true, holds an input layer while open
  onOpen?: (cause: PopoverOpenCause) => void;
  onPin?: () => void; // a trigger click pinned a hover-opened popover
  onClose?: () => void;
  onReposition?: () => void; // after each placement, scroll and resize too
  onCancel?: (event: KeyboardEvent) => void; // Escape, before closing
}

type PopoverOpenCause = "hover" | "invoke";
type PopoverSide = "above" | "below" | "left" | "right";
type AnchorAlign = "center" | "start" | "end";
```

`claimsInput` holds an [input layer](./input-layers.md). `AnchorAlign` comes
from [`anchoredPosition`](../geometry.md#anchoredposition).

## Members

- `show()`, `hide()`, `reposition()`, `open`.
- `onPointerEnter`, `onPointerLeave`: bound hover handlers.
- `onBeforeToggle`, `onToggle`: bound handlers for the popover's toggle
  events.

## Placement

- `show()` places the popover in the same task, so its first frame is already
  against the anchor. A popover opened by `popovertarget` is placed on
  `toggle`, which can be a frame late.
- Each placement sets `--jolly-overlay-origin` to the point nearest the
  anchor's centre, which the overlay motion scales from.
- Focus returns on close only to an element anchor, before `onClose` runs.
- When a host update replaces an open popover or its element anchor, the
  controller closes it.

## Hover

```ts
const popup = new PopoverController(this, {
  anchor: () => this._button,
  popover: () => this._panel,
  openOnHover: { delay: 200 },
  closeOnHoverLeave: { delay: 200 },
  side: () => this.bottomToolbar ? "above" : "below"
});

html`<button popovertarget="options"
  @pointerenter=${popup.onPointerEnter}
  @pointerleave=${popup.onPointerLeave}>Options</button>
<div id="options" popover
  @pointerenter=${popup.onPointerEnter}
  @pointerleave=${popup.onPointerLeave}
  @beforetoggle=${popup.onBeforeToggle}
  @toggle=${popup.onToggle}>...</div>`;
```

- `openOnHover`: bind both handlers to the trigger. A delay of zero or less
  opens at once. Leaving the trigger cancels a pending open.
- `closeOnHoverLeave`: bind both handlers to the trigger and the popover.
  Entering either one cancels a pending close.
- Touch pointers, disabled triggers and point anchors do not open on hover.
- Hover does not move focus. Keyboard focus inside the popover keeps it open
  until the pointer enters the popover.
- `keepWhileEditing` suits a popover of form fields: leaving it closes nothing
  while it holds focus or a button is pressed, so it stays open after a field
  was clicked or dragged, until a click outside or <kbd>Escape</kbd>.
- The first click on the trigger of a hover-opened popover pins it open
  instead of closing it, then calls `onPin`.
- `onOpen` gets `"hover"` when the hover timer opened the popover, and
  `"invoke"` for `show()` or a native toggle. It reads the cause on
  `beforetoggle`, so bind `onBeforeToggle`; without it the cause is always
  `"invoke"`. A host that moves focus on open should do it only for
  `"invoke"`, and again from `onPin`.
- `show()`, `hide()`, native toggles and disconnection cancel pending hover
  timers.
