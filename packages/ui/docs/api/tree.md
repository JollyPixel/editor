# `jolly-tree`

A tree of rows with selection, renaming, visibility, locking and drag and drop.
It never changes its own data: write the event details back.

```ts
const tree = document.querySelector("jolly-tree");
tree.nodes = [
  {
    id: "scene",
    label: "Scene",
    children: [{ id: "camera", label: "Camera" }]
  }
];
tree.expanded = ["scene"];
```

The [Hierarchy panels](../guides/hierarchy-panels.md) guide builds a full
panel.

## Properties

```ts
interface Tree<TData> {
  nodes: TreeNode<TData>[]; // property only
  selected: string[]; // property only
  expanded: string[]; // property only
  multiple: boolean;
  requireSelection: boolean; // attribute require-selection
  filter: string; // shows matching rows and their ancestors
  virtual: boolean; // renders only the rows near the viewport

  reorderable: boolean; // adds a drag grip to each row
  rowDrag: boolean; // attribute row-drag, the whole row drags
  acceptDrop: TreeDropAccept | null; // property only
  dragOut: TreeDragOut | null; // property only

  renamable: boolean;
  validateRename: TreeRenameValidator | null; // property only
  // attribute activate-on-double-click, instead of renaming
  activateOnDoubleClick: boolean;

  indentGuides: boolean; // attribute indent-guides
  indentGuidesScope: "all" | "selected";
  toggleStyle: "chevron" | "box"; // attribute toggle-style
  // attribute reserve-toggle, default "level"
  // "tree" aligns leaves across the whole tree
  reserveToggle: "level" | "tree";
  // attribute swatch-position, default "end"
  swatchPosition: "start" | "end";
}
```

- Assign new arrays instead of mutating the current ones.
- Set `virtual` before the first render, and give the tree a bounded height.

## `TreeNode`

```ts
interface TreeNode<TData = unknown> {
  id: string;
  label: string;
  children?: TreeNode<TData>[]; // even empty, marks a branch
  collapsible?: boolean; // false: always open, no toggle
  icon?: IconName;
  iconColor?: string;
  avatar?: PeerAvatar; // drawn instead of the icon
  visible?: boolean; // adds an eye toggle
  // Adds a lock toggle. "inherited": locked by a row above, no toggle.
  locked?: boolean | "inherited";
  renamable?: boolean; // needs renamable on the tree too
  detail?: string; // short muted text, such as a count
  badges?: TreeBadge[];
  swatch?: TreeSwatch;
  warning?: string; // warning icon with this text
  pending?: string; // spinner with this label
  data?: TData; // yours, never read
}

interface TreeBadge {
  color: string;
  title?: string;
  icon?: IconName; // instead of a dot
}

interface TreeSwatch {
  title: string;
  color?: string; // empty swatch when omitted
  ring?: string; // outline colour
}
```

Set `iconColor` to a CSS color to override the row icon’s tone, including on hover and selection. Omit it to use the registered tone.

## Events

```ts
interface DataEventMap {
  // id: the row acted on, null for the empty area
  "jolly-select": { selected: string[]; id: string | null; };
  // Enter or double click
  "jolly-activate": { id: string; shiftKey: boolean; };
  "jolly-activate-swatch": { id: string; };
  "jolly-context-request": JollyContextRequestDetail;
  "jolly-toggle-expand": { id: string; expanded: boolean; };
  "jolly-toggle-visible": { id: string; visible: boolean; };
  "jolly-toggle-lock": { id: string; locked: boolean; };
  "jolly-rename": { id: string; name: string; };
  // Ends every rename, null when nothing was committed
  "jolly-rename-end": { id: string; name: string | null; };
  "jolly-reparent": JollyReparentDetail;
}

interface JollyContextRequestDetail {
  id: string | null; // null below the rows
  x: number;
  y: number;
  row: AnchorRect | null;
}

interface JollyReparentDetail {
  movedIds: string[];
  targetId: string;
  where: "above" | "inside" | "below";
}
```

The tree has no menu of its own: open a
[`jolly-context-menu`](./containers/context-menu.md#menu-sessions) on
`jolly-context-request`.

## Methods

```ts
beginRename(id: string): boolean; // false when it cannot start
reveal(id: string): void; // scrolls to the row, ancestors expanded
applySearch(query: SearchQuery): number; // sets filter
filtersOut(id: string): boolean; // whether filter hides the row
```

## Rename and drop rules

```ts
tree.validateRename = ({ id, name }) =>
  siblingNamed(id, name) ? `"${name}" already exists` : null;

tree.acceptDrop = ({ movedIds, targetId, where }) =>
  where !== "inside" || isGroup(targetId);
```

- `validateRename` returns the error to show, or `null`. A blank or unchanged
  name is never emitted.
- `acceptDrop` runs on every pointer move, so keep it cheap. A drop into the
  row's own subtree is always refused.

## Dragging rows out

`dragOut` lets a drag end outside the tree. Return `true` from `over` to claim
the point: releasing there calls `drop` instead of emitting `jolly-reparent`.

```ts
interface TreeDragOut {
  over(drag: TreeDragOutPoint): boolean;
  drop(drag: TreeDragOutPoint): void;
  leave(): void;
}

interface TreeDragOutPoint {
  movedIds: readonly string[];
  clientX: number;
  clientY: number;
}
```

## Styling

- Parts: `content`, `leaf`, `branch`, `selected`, `grip`, `swatch`, `match`.
- `--jolly-tree-indent`: default `16px`.
- `--jolly-tree-row-padding-inline`: default `--jolly-space-1`.
- `--jolly-tree-icon-size`: default `12px`.
- `--jolly-tree-avatar-size`: default `16px`.
- `--jolly-tree-guide-color`

## Tree data

Helpers over `TreeNode` arrays, from the root entry point.

- `new TreeReparent({ nodes, ...detail, accept? })`: the drop described by a
  `jolly-reparent` event. `accept` is the tree's `acceptDrop`.
  - `allowed`: whether the drop is accepted. `false` for an unknown target.
  - `moves()`: the drop as steps, for a store that moves one node at a time.
    Empty for a refused drop.
  - `nodes()`: the reparented tree. The same array for a refused drop.
- `new TreeSnapshot(nodes, expanded?, reserveToggle?)`: an index of one tree.
  - `node(id)`: the node or `null`.
  - `parentId(id)`: `null` for a root node, `undefined` for an unknown id.
  - `isSelfOrDescendant(ancestorId, id)`
  - `visibleRows`: the visible rows as `FlatTreeRow`.
- `isExpandable(node)`: the row has a toggle.
- `resolveSelection(options)`: the selection after a click.

```ts
interface TreeReparentOptions<TData> {
  nodes: TreeNode<TData>[];
  movedIds: string[];
  targetId: string;
  where: "above" | "inside" | "below";
  accept?: TreeDropAccept | null;
}

interface ReparentMove {
  id: string;
  parentId: string | null;
  beforeId?: string; // last when omitted
}
```
