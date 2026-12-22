# Folders and field groups

## `jolly-folder`

Groups rows under a collapsible header.

```html
<jolly-folder key="transform" label="Transform">
  <jolly-vector3 label="Position"></jolly-vector3>
</jolly-folder>
```

### Properties

```ts
interface Folder {
  label: string;
  key: string;
  open: boolean; // default true
  collapsible: boolean; // default true
  reorderable: boolean; // shows the grip, set by a reorderable pane
  flush: boolean; // no content indent
  storageKey: string; // attribute storage-key, stores open
  storage: StorageAdapter; // property only, default LocalStorageAdapter

  // Set during a reorder.
  dragging: boolean;
  grabbed: boolean;
}
```

Turn `collapsible` off with the property. An absent attribute does not:

```ts
html`
  <jolly-folder
    label="Block Library"
    .collapsible=${false}
  ></jolly-folder>
`;
```

### Events

```ts
interface FolderEvents {
  "jolly-toggle": { open: boolean; };
  // From the grip, handled by a reorderable pane or a FolderReorder.
  "jolly-folder-drag": { folder: Folder; event: PointerEvent; };
  "jolly-folder-reorder": {
    folder: Folder;
    command: "start" | "up" | "down" | "finish" | "cancel";
  };
}
```

### Header actions

Elements in the `actions` slot stay visible while the folder is closed, and
clicking them does not toggle it.

```html
<jolly-folder label="Block Library">
  <jolly-button
    slot="actions"
    icon="plus"
    icon-only
    label="Add block"
  ></jolly-button>
</jolly-folder>
```

### Searching

In a [searchable pane](./pane.md#searching-content), a folder whose `label`
matches keeps all its content. Otherwise it filters its rows, and opens while
one matches.

### Slots and styling

- Slots: default, `actions`.
- Parts: `header`, `content`.
- `--jolly-folder-indent`: default `--jolly-space-1`.
- `--jolly-folder-action-size`
- `--jolly-folder-action-fg`, `-bg`, `-bg-hover`, `-bg-focus`, `-bg-active`
- `--jolly-folder-action-danger-fg`, `-bg`, `-bg-hover`, `-bg-focus`

## `jolly-show-more`

Shows its first rows and hides the rest behind a "Show N more" button.

```html
<jolly-show-more limit="5" storage-key="inspector:more:mesh">
  <jolly-select label="Geometry"></jolly-select>
  <jolly-number label="Width"></jolly-number>
  <!-- more rows -->
</jolly-show-more>
```

```ts
interface ShowMore {
  limit: number; // default 5
  expanded: boolean; // default false
  storageKey: string; // attribute storage-key, stores expanded
  storage: StorageAdapter; // property only, default LocalStorageAdapter
}
```

- The button appears only when two or more rows would be hidden.
- A search shows every match, whatever the limit.
- Parts: `toggle`.

## `jolly-fields`

Stacks fields in a column, for a dialog or a pane section without a folder.

```html
<jolly-fields>
  <jolly-text label="Name"></jolly-text>
  <jolly-number label="Columns"></jolly-number>
</jolly-fields>
```

- `--jolly-row-gap`: default `4px`.

## `FolderReorder`

Reorders folders rendered from a model. Folders slotted in a `reorderable`
pane do not need it.

```ts
import { FolderReorder } from "@jolly-pixel/ui";

#reorder = new FolderReorder(this, {
  folders: () => [
    ...this.renderRoot.querySelectorAll<Folder>("jolly-folder")
  ],
  zone: () => this.#list(),
  commit: (order, folder) => this.model.move(
    folder.key,
    order[order.indexOf(folder) + 1]?.key
  ),
  announce: (message) => {
    this.#announcement = message;
    this.requestUpdate();
  }
});

html`<div
  @jolly-folder-drag=${this.#reorder.onDrag}
  @jolly-folder-reorder=${this.#reorder.onReorder}
>...</div>`;
```

```ts
interface FolderReorderOptions {
  folders(): readonly Folder[]; // the committed order
  zone(): HTMLElement; // drop area
  // Called only when the order changed.
  commit(order: readonly Folder[], folder: Folder): void;
  announce(message: string): void; // show it in an aria-live region
}
```

- Set `reorderable` on the folders.
- Write the order to the model in `commit`: the DOM is not reordered for you.
- `cancel()` stops the current move.
