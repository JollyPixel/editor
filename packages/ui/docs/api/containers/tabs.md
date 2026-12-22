# `jolly-tabs`

A tab set over direct `jolly-tab` children.

```html
<jolly-tabs value="build">
  <jolly-tab value="build" label="Build">Build settings</jolly-tab>
  <jolly-tab value="paint" label="Paint">Paint settings</jolly-tab>
  <jolly-button slot="list-end" icon="plus" icon-only label="Add">
  </jolly-button>
</jolly-tabs>
```

## Properties

```ts
interface Tabs {
  value: string; // default: the first enabled tab
  orientation: "horizontal" | "vertical"; // default "horizontal"
  variant: "default" | "skew" | "line"; // default "default"
  reorderable: boolean;
}
```

`"skew"` draws parallelograms. `"line"` draws a thin bar without labels, which
show on hover or focus.

## `jolly-tab`

```ts
interface Tab {
  label: string;
  value: string;
  disabled: boolean;
  closable: boolean;
  tooltip: string;
  badge: string; // short chip after the label
  action: IconName; // secondary button in the tab
  actionLabel: string; // attribute action-label
  icon: IconName;
  iconOnly: boolean; // attribute icon-only
  fixed: boolean; // cannot be dragged
  modified: boolean; // unsaved changes mark
  detachable: boolean; // can be dragged out of the strip
  detached: boolean; // marks content shown in another window
  status: "idle" | "busy" | "failed"; // default "idle"

  active: boolean; // set by jolly-tabs
}
```

## Events

The element never removes or moves a tab itself: the listener does.

```ts
interface TabsEvents {
  "jolly-tab-change": { value: string; }; // user selection
  "jolly-tab-close": { value: string; }; // close button or middle click
  "jolly-tab-action": { value: string; };
  "jolly-tab-edit": { value: string; }; // double click or F2
  "jolly-tab-context-request": { value: string; x: number; y: number; };
  "jolly-tab-reorder": { value: string; index: number; };
  "jolly-tab-detach": {
    value: string;
    screenX: number;
    screenY: number;
  };
}
```

Move the tab before the `jolly-tab-reorder` listener returns, or it slides
back:

```ts
tabs.addEventListener("jolly-tab-reorder", (event) => {
  const { value, index } = event.detail;
  const all = [...tabs.querySelectorAll("jolly-tab")];
  const moved = all.find((tab) => tab.value === value);
  const rest = all.filter((tab) => tab !== moved);
  tabs.insertBefore(moved, rest[index] ?? null);
});
```

## Slots and styling

- Slots: default, `list-end` (after the last tab, always visible).
- Parts: `strip`, `list`, `tab`, `tab-selected`, `tab-dragging`,
  `tab-detaching`, `tab-detached`, `badge`, `action`, `action-selected`,
  `close`, `close-selected`, `modified`, `failed`, `detached`, `loading`,
  `tip`.
- Sizes: `--jolly-tab-icon-size`, `--jolly-tab-close-size`,
  `--jolly-tab-close-icon-size`, `--jolly-tab-modified-size`,
  `--jolly-tab-status-size`, `--jolly-tab-corner-size`,
  `--jolly-tab-text-max-width`.
- Colours: `--jolly-tab-bg-hover`, `--jolly-tab-selected-bg`,
  `--jolly-tab-selected-bg-hover`, `--jolly-tab-close-bg-hover`,
  `--jolly-tab-close-fg-hover`, `--jolly-tab-close-rest-opacity`,
  `--jolly-tab-badge-bg`, `--jolly-tab-badge-fg`, `--jolly-tab-loading-color`,
  `--jolly-tab-detached-border`, `--jolly-tab-marker-ring`.
- Skew: `--jolly-tab-skew`, `--jolly-tab-skew-seam`.
- Line: `--jolly-tab-line-size`, `--jolly-tab-line-hit`,
  `--jolly-tab-line-gap`, `--jolly-tab-line-max-width`,
  `--jolly-tab-line-fill`, `--jolly-tab-line-fill-hover`.

Stretch the tabs over the strip:

```css
jolly-tabs::part(tab) {
  flex: 1 1 0;
}
```
