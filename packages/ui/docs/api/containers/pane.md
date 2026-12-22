# Panes

## `jolly-pane`

A titled panel with an actions slot.

```html
<jolly-pane key="inspector" heading="Inspector" collapsible>
  <jolly-button slot="actions">Reset</jolly-button>
  <jolly-folder label="Transform"></jolly-folder>
</jolly-pane>
```

### Properties

```ts
interface PaneElement {
  heading: string;
  icon: IconName;
  tone: IconTone | ""; // default: the icon's tone
  key: string; // identity in a dock layout
  reorderable: boolean; // its folders can be reordered
  collapsible: boolean;
  collapsed: boolean;
  grow: boolean;
  locked: boolean; // cannot be moved in a dock layout
  disabled: boolean; // content dimmed and inert, tab not selectable
  searchable: boolean;
  // Size in px when first floated.
  floatWidth: number | undefined; // attribute float-width
  floatHeight: number | undefined; // attribute float-height
  storageKey: string; // attribute storage-key
  storage: StorageAdapter; // property only, default LocalStorageAdapter
  fieldLocks: FieldLockSource | null; // property only

  // Set by its container.
  movable: boolean;
  dragging: boolean;
  grouped: boolean; // inside a jolly-pane-group
  inactive: boolean; // another tab of its group is shown

  readonly ownTone: IconTone | null; // tone, or the icon's
  readonly areaTone: IconTone | null; // the dock's with share-tone
  // The pane, or its group when grouped.
  readonly chromeElement: HTMLElement;
  readonly searchQuery: string;
}
```

- A pane with a tone is a [toned area](../theme/tokens.md#toned-areas).
- `fieldLocks` feeds every field below the pane, see
  [Field locks](../peer/marks.md#field-locks).

### Events

```ts
interface PaneEvents {
  "jolly-toggle": { open: boolean; };
  "jolly-reorder": { keys: string[]; }; // new folder order
  "jolly-search": { query: string; }; // trimmed, "" when cleared
}
```

### Methods

```ts
openSearch(): Promise<void>;
clearSearch(): void; // the box stays open
```

### Searching content

A `searchable` pane has a search box in its header, opened with Ctrl+F (⌘F on
macOS). The query goes to each slotted element with an `applySearch` method
([`Searchable`](../core/search.md#searchable)): fields, folders, `jolly-tree` and
`jolly-property-row`. Elements without a match are hidden, and other elements
stay as they are. For anything else, listen to `jolly-search`.

### Slots and styling

- Slots: default, `actions` (header).
- Parts: `header`, `icon`, `title`, `actions`, `content`, `search`,
  `no-matches`.
- `--jolly-header-texture-color`, `--jolly-header-texture-opacity`

## `jolly-pane-group`

Shows one of several panes at a time behind a tab strip. A dock layout creates
and removes groups as users move panes.

```html
<jolly-pane-group active="blocks">
  <jolly-pane key="general" heading="General"></jolly-pane>
  <jolly-pane key="blocks" heading="Blocks"></jolly-pane>
  <jolly-button slot="actions" icon="plus" icon-only label="Add">
  </jolly-button>
</jolly-pane-group>
```

```ts
interface PaneGroup {
  active: string; // pane key, default the first enabled pane

  panes(): PaneElement[];
  activePane(): PaneElement | null;
}

interface PaneGroupEvents {
  "jolly-tab-change": { value: string; };
}
```

- A tab shows the pane's `icon` and `heading`, or only the icon when the strip
  is too narrow.
- Slots: default, `actions` (end of the tab strip, for the whole group).
- Parts: `tabs`, `tab`, `tab-selected`, `tab-icon`, `tab-label`, `actions`,
  `panels`.
