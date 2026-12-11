# `jolly-tabs`

`jolly-tabs` renders direct [`jolly-tab`](./tab.md) children as an accessible
tab set.

```html
<jolly-tabs value="build">
  <jolly-tab value="build" label="Build">Build settings</jolly-tab>
  <jolly-tab value="paint" label="Paint">Paint settings</jolly-tab>
</jolly-tabs>
```

## Properties

```ts
interface Tabs {
  value: string;
  orientation: "horizontal" | "vertical"; // default "horizontal"
  variant: "default" | "skew" | "line"; // default "default"
  reorderable: boolean;
}
```

- An absent, disabled or unknown `value` selects the first enabled tab, once
  the tabs are slotted. A value set before that is kept.
- A tab appended in the same turn as the value selecting it stays selected.

## Events

```ts
interface TabsEvents {
  "jolly-tab-change": { value: string; }; // user selection
  "jolly-tab-close": { value: string; };
  "jolly-tab-action": { value: string; };
  "jolly-tab-edit": { value: string; };
  "jolly-tab-context-request": { value: string; x: number; y: number; };
  "jolly-tab-reorder": { value: string; index: number; };
  "jolly-tab-detach": { value: string; screenX: number; screenY: number; };
}
```

The element never removes or moves a tab itself: the listener does.

- `jolly-tab-edit` asks the host to rename or edit a tab. It fires on a double
  click, after the first click selected the tab, and on F2 for the focused
  tab. A disabled tab fires it too without being selected.
- `jolly-tab-context-request` asks the host to open a menu for a tab. It fires
  on a right click, at the pointer, and on the context menu key or Shift+F10,
  below the focused tab. It does not select the tab.
- A double click leaves the tab unfocused, so focus restored to it later, such
  as by a closing dialog, draws no focus ring. F2 keeps the focus.

## Keyboard

Home, End and the arrow keys of the orientation move between enabled tabs. F2
emits `jolly-tab-edit` for the focused tab.

## Closable tabs

- A `closable` tab has a close button inside it. It is skipped by keyboard
  focus.
- Clicking it, or middle-clicking the tab, emits `jolly-tab-close` and does not
  select the tab.

```js
tabs.addEventListener("jolly-tab-close", (event) => {
  const closed = [...tabs.querySelectorAll("jolly-tab")].find(
    (tab) => tab.value === event.detail.value
  );
  closed?.remove();
});
```

## Reordering

- In a `reorderable` set, the user drags a tab along the strip. The other tabs
  slide aside.
- Dropping emits `jolly-tab-reorder`. `index` is the position the tab asks for.
- Move the `jolly-tab` before the listener returns, and it glides into place.
  A listener that moves nothing, or Escape, slides every tab back.
- A `fixed` tab cannot be dragged and keeps its index.

```js
tabs.addEventListener("jolly-tab-reorder", (event) => {
  const tabList = [...tabs.querySelectorAll("jolly-tab")];
  const moved = tabList.find((tab) => tab.value === event.detail.value);
  const rest = tabList.filter((tab) => tab !== moved);
  tabs.insertBefore(moved, rest[event.detail.index] ?? null);
});
```

## Detaching

- The user drags a [`detachable`](./tab.md) tab more than 40px away from the
  strip, across its orientation. The tab fades and the other tabs slide back.
- Releasing it there emits `jolly-tab-detach` with the screen position of the
  release. Dragging it back over the strip reorders it again.
- A tab can be `detachable` in a strip that is not `reorderable`. A `fixed`
  tab cannot be detached.

```js
tabs.addEventListener("jolly-tab-detach", (event) => {
  const { value, screenX, screenY } = event.detail;
  window.open(`/edit/${value}`, value, `popup,left=${screenX},top=${screenY}`);
});
```

## Tab actions

- A tab with an `action` icon has a secondary button inside it.
- Clicking it emits `jolly-tab-action` and does not select the tab.
- It appears over the end of the label while the tab is hovered or its
  button has keyboard focus, so the tab never changes width.
- The button itself is skipped by keyboard focus and stays enabled on a
  disabled tab.

```html
<jolly-tab value="grass" label="grass" badge="12" action="pencil" action-label="Edit"></jolly-tab>
```

## Trailing controls

The `list-end` slot sits after the last tab, outside the scroll area, so it
stays visible when the tabs overflow.

```html
<jolly-tabs>
  <jolly-tab value="grass" label="grass"></jolly-tab>
  <jolly-button slot="list-end" icon="plus" icon-only label="Add"></jolly-button>
</jolly-tabs>
```

With empty panels, `jolly-tabs` works as a plain strip: the panel area
collapses to zero height.

## Skew variant

`variant="skew"` draws taller tabs as a chain of parallelograms, for a
horizontal strip at the start of its row. A `list-end` control joins the chain.

```css
jolly-tabs {
  --jolly-tab-skew: 8px; /* horizontal run of the slant */
  --jolly-tab-skew-seam: 2px; /* gap between two tabs */
}
```

## Line variant

`variant="line"` shrinks each tab to an unlabelled segment of a thin bar, for
a horizontal strip that must take almost no height.

- Segments share the strip width, up to a maximum width each.
- The label, and the `tooltip` under it, show in a tip below the segment on
  hover or keyboard focus. The label stays the accessible name.
- Badges, actions, close buttons and status marks are hidden.

```css
jolly-tabs {
  --jolly-tab-line-size: 3px; /* bar thickness */
  --jolly-tab-line-hit: 8px; /* segment height, the pointer target */
  --jolly-tab-line-gap: 2px;
  --jolly-tab-line-max-width: 120px;
  --jolly-tab-line-fill: rgb(128 128 128 / 15%);
  --jolly-tab-line-fill-hover: #7b828c;
}
```

## Parts

- `strip`: the tab list plus the `list-end` slot.
- `list`: the scrollable tablist.
- `tab`, `tab-selected`, `tab-dragging`, `tab-detaching`, `tab-detached`: a
  tab item, with its buttons.
- `badge`: the badge chip.
- `action`, `action-selected`: the action button.
- `close`, `close-selected`: the close button.
- `modified`, `failed`, `detached`: the status marks.
- `loading`: the line of a busy tab.
- `tip`: the hover label of the line variant.

Tabs size to their label. Stretch them with:

```css
jolly-tabs::part(tab) {
  flex: 1 1 0;
}
```

## Styling

A tab is at least `--jolly-control-height` tall. The strip has no resting
fill: hover tints neutral, selection tints with the accent and adds a 2px
accent bar.

```css
jolly-tabs {
  --jolly-tab-icon-size: 16px;
  --jolly-tab-close-size: 14px;
  --jolly-tab-close-icon-size: 8px;
  --jolly-tab-modified-size: 8px;
  --jolly-tab-status-size: 10px;
  --jolly-tab-corner-size: 13px; /* failed and detached badges on the icon */
  --jolly-tab-close-rest-opacity: 0.6; /* × on a tab neither hovered nor selected */
  --jolly-tab-text-max-width: none; /* longer labels end with an ellipsis */
}
```

Colour tokens: `--jolly-tab-bg-hover`, `--jolly-tab-selected-bg`,
`--jolly-tab-selected-bg-hover`, `--jolly-tab-close-bg-hover`,
`--jolly-tab-close-fg-hover`, `--jolly-tab-badge-bg`, `--jolly-tab-badge-fg`,
`--jolly-tab-loading-color`, `--jolly-tab-detached-border` and
`--jolly-tab-marker-ring`, the ring between an icon and its marks: set it
to the tab's background.
