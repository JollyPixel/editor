# `jolly-context-menu`

A list of actions opened at a point or below a button.

```ts
import "@jolly-pixel/ui/elements/context-menu";

const menu = document.createElement("jolly-context-menu");
menu.label = "Row actions";
menu.items = [
  { id: "rename", label: "Rename" },
  "separator",
  { id: "delete", label: "Delete", icon: "trash", intent: "danger" }
];
document.body.append(menu);

row.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  row.focus();
  menu.openAt(event.clientX, event.clientY);
});
menu.addEventListener("jolly-context-action", (event) => {
  run(event.detail.id);
});
```

Focus the target before `openAt`: the menu returns focus to it on close.

## Properties

```ts
interface ContextMenu {
  items: readonly ContextMenuEntry[]; // property only
  label: string; // accessible name
  align: AnchorAlign; // "start" (default), "center" or "end"
  hover: boolean; // default false, open on hover of the trigger
  gap: number; // px, default 0

  readonly open: boolean;
}

type ContextMenuEntry = ContextMenuItem | "separator";

interface ContextMenuItem {
  id: string;
  label: string;
  icon?: IconName;
  swatch?: ContextMenuSwatch; // drawn instead of the icon
  disabled?: boolean;
  intent?: "danger";
  shortcut?: string; // text drawn after the label
  checked?: boolean; // makes it a checkbox, not flipped by the menu
  // A submenu. The id of its item is never emitted.
  items?: readonly ContextMenuEntry[];
}

interface ContextMenuSwatch {
  color: string; // any CSS colour
  ring?: string; // outline colour
}
```

## Events

```ts
interface ContextMenuEvents {
  "jolly-context-action": { id: string; }; // after the menu closed
}
```

## Methods

```ts
openAt(x: number, y: number): void; // viewport point
openBelow(trigger: HTMLElement): void;
close(): void;
```

## Trigger buttons

`onTriggerClick`, `onTriggerPointerEnter` and `onTriggerPointerLeave` are bound
handlers for a button that opens the menu. The pointer handlers only act with
`hover`.

```ts
html`<button
  aria-haspopup="menu"
  @click=${menu.onTriggerClick}
  @pointerenter=${menu.onTriggerPointerEnter}
  @pointerleave=${menu.onTriggerPointerLeave}
>Options</button>`;
```

## Menu sessions

A `MenuSession` pairs entries with the function that runs them.
`ContextMenuController` opens a session and runs the chosen id on it.

```ts
import {
  ContextMenuController,
  MenuSession,
  disableEntries,
  type MenuEntry
} from "@jolly-pixel/ui";

const rowMenu: readonly MenuEntry<"rename" | "delete">[] = [
  { id: "rename", label: "Rename" },
  { id: "delete", label: "Delete", intent: "danger" }
];

const controller = new ContextMenuController(
  () => menu,
  (id) => id === null ? MenuSession.EMPTY : MenuSession.forRow(
    disableEntries(rowMenu, () => locked),
    () => rows.has(id),
    (action) => rowActions[action](id)
  )
);

tree.addEventListener(
  "jolly-context-request",
  controller.onContextRequest
);
menu.addEventListener(
  "jolly-context-action",
  controller.onContextAction
);
```

### `MenuSession`

- `MenuSession.from(items, run)`: calls `run(action, point)` for an enabled
  item, and ignores any other id.
- `MenuSession.forRow(items, exists, run)`: also ignores the action when
  `exists()` is `false`, for a row removed while its menu was open.
- `MenuSession.picker(options, emptyLabel, run)`: one item per
  `{ label, value }` option; `run(value)` receives the chosen one. Without
  options, shows `emptyLabel` disabled.
- `MenuSession.EMPTY`: no entries.

### `ContextMenuController`

```ts
new ContextMenuController(
  menu: () => Pick<ContextMenu, "items" | "openAt">,
  // null: no row was hit
  openSession: (id: string | null) => MenuSession
)
```

- `open(session, point)`: opens the menu on a session.
- `run(id, actionId, point)`: runs an action of `openSession(id)` without
  opening the menu, for a toolbar button.
- `onContextRequest`, `onContextAction`: bound listeners.

### Helpers

- `disableEntries(entries, disabled)`: a copy where items with `disabled(id)`
  true are disabled.
- `menuPointBelow(event)`: the `{ x, y }` bottom-left corner of
  `event.currentTarget`.
