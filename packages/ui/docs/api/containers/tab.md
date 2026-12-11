# `jolly-tab`

`jolly-tab` is one panel owned by [`jolly-tabs`](./tabs.md). The default slot
holds the panel content.

```html
<jolly-tab value="build" label="Build">Build settings</jolly-tab>
```

## Properties

```ts
interface Tab {
  label: string;
  value: string;
  disabled: boolean;
  closable: boolean; // adds a close button
  tooltip: string; // title of the tab button
  badge: string; // short chip after the label, such as a count
  action: IconName; // secondary button in the tab
  actionLabel: string; // attribute action-label
  icon: IconName;
  iconOnly: boolean; // attribute icon-only
  fixed: boolean; // keeps its place in a reorderable strip
  modified: boolean; // unsaved changes
  detachable: boolean; // can be dragged out of the strip
  detached: boolean; // its content lives in a separate window
  status: "idle" | "busy" | "failed"; // default "idle"

  active: boolean; // set by jolly-tabs
}
```

- `iconOnly` hides the label, which stays the accessible name and, without a
  `tooltip`, the title.
- `actionLabel` is the action's accessible name and tooltip.
- `detachable` lets the user drag the tab out of the strip, which emits
  [`jolly-tab-detach`](./tabs.md#detaching).
- `detached` draws a dashed outline and, with an `icon`, a window badge. Set
  it on a tab whose content you moved out, for example after
  `jolly-tab-detach`. Announced as "In a separate window".
- Events are raised by the parent, see [`jolly-tabs`](./tabs.md#events).

## Status marks

- `modified`: a dot. Announced as "Unsaved changes".
- `status="busy"`: a line sweeps along the tab's bottom edge, and
  `aria-busy`. Announced as "Loading". Under reduced motion the line stands
  still.
- `status="failed"`: a warning. Announced as "Failed to load".
- With an `icon`, the dot sits on the icon's top corner and the failed or
  `detached` badge on its bottom corner. They stay shown on hover.
- Without an icon, a closable tab shows the dot or warning in place of its
  close glyph until hovered; other tabs show it after the label. The warning
  replaces the dot.
