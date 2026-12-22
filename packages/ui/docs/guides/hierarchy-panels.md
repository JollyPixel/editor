# Hierarchy panels

Show layers or scene objects in a [`jolly-tree`](../api/data/tree.md). The tree
holds no state: the panel writes each event back to the model.

## 1. Render the nodes

```ts
import { LitElement, html } from "lit";
import {
  customElement,
  property,
  query,
  state
} from "lit/decorators.js";
import type { ContextMenu, Tree, TreeNode } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/tree";

@customElement("layer-panel")
export class LayerPanel extends LitElement {
  @property({ attribute: false })
  declare layers: LayerStore;

  @state()
  declare expanded: string[];

  @query("jolly-tree")
  declare tree: Tree;

  @query("jolly-context-menu")
  declare menu: ContextMenu;

  #nodes: TreeNode[] = [];

  constructor() {
    super();
    this.expanded = [];
  }

  override render() {
    this.#nodes = this.layers.roots().map(toNode);

    return html`
      <jolly-tree
        reorderable
        renamable
        .nodes=${this.#nodes}
        .selected=${this.layers.selection}
        .expanded=${this.expanded}
        @jolly-select=${this.#onSelect}
        @jolly-toggle-expand=${this.#onToggleExpand}
        @jolly-toggle-visible=${this.#onToggleVisible}
        @jolly-rename=${this.#onRename}
        @jolly-reparent=${this.#onReparent}
        @jolly-context-request=${this.#menu.onContextRequest}
      ></jolly-tree>
      <jolly-context-menu
        label="Layer actions"
        @jolly-context-action=${this.#menu.onContextAction}
      ></jolly-context-menu>
    `;
  }
}

function toNode(layer: Layer): TreeNode {
  return {
    id: layer.id,
    label: layer.name,
    visible: layer.visible,
    renamable: true,
    children: layer.isGroup ? layer.children.map(toNode) : undefined
  };
}
```

Subscribe the panel to the store, as in
[Building an inspector](./building-an-inspector.md#2-follow-changes-made-elsewhere).

## 2. Write the events back

```ts
import type {
  JollyRenameDetail,
  JollySelectDetail,
  JollyToggleExpandDetail,
  JollyToggleVisibleDetail
} from "@jolly-pixel/ui";

#onSelect = (event: CustomEvent<JollySelectDetail>) => {
  this.layers.select(event.detail.selected);
};

#onToggleExpand = (event: CustomEvent<JollyToggleExpandDetail>) => {
  const { id, expanded } = event.detail;
  this.expanded = expanded ?
    [...this.expanded, id] :
    this.expanded.filter((other) => other !== id);
};

#onToggleVisible = (event: CustomEvent<JollyToggleVisibleDetail>) => {
  this.layers.setVisible(event.detail.id, event.detail.visible);
};

#onRename = (event: CustomEvent<JollyRenameDetail>) => {
  this.layers.rename(event.detail.id, event.detail.name);
};
```

## 3. Move rows

`resolveReparentMoves` turns a drop into steps that each move one node:

```ts
import {
  resolveReparentMoves,
  type JollyReparentDetail
} from "@jolly-pixel/ui";

#onReparent = (event: CustomEvent<JollyReparentDetail>) => {
  const moves = resolveReparentMoves({
    nodes: this.#nodes,
    ...event.detail
  });
  this.layers.move(moves);
};
```

Limit the drops with
[`acceptDrop`](../api/data/tree.md#rename-and-drop-rules).

## 4. Add a row menu

```ts
import {
  ContextMenuController,
  MenuSession,
  type MenuEntry
} from "@jolly-pixel/ui";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";

type LayerAction = "rename" | "delete";

const kLayerMenu: readonly MenuEntry<LayerAction>[] = [
  { id: "rename", label: "Rename" },
  "separator",
  { id: "delete", label: "Delete", intent: "danger" }
];

#menu = new ContextMenuController(
  () => this.menu,
  (id) => {
    if (id === null) {
      return MenuSession.EMPTY;
    }

    return MenuSession.forRow(
      kLayerMenu,
      () => this.layers.has(id),
      (action) => this.#actions[action](id)
    );
  }
);

#actions: Record<LayerAction, (id: string) => unknown> = {
  rename: (id) => this.tree.beginRename(id),
  delete: async(id) => {
    const confirmed = await showConfirm({
      title: "Delete layer?",
      message: "This cannot be undone.",
      danger: true
    });
    if (confirmed) {
      this.layers.remove(id);
    }
  }
};
```

A toolbar button runs the same action without the menu:

```ts
this.#menu.run(this.selectedId, "delete", {
  x: event.clientX,
  y: event.clientY
});
```

## 5. Open a menu from a button

```ts
import { menuPointBelow } from "@jolly-pixel/ui";

#openLighting = (event: MouseEvent) => {
  this.#menu.open(
    MenuSession.picker(kLightingOptions, "No modes", (mode) => {
      this.view.update({ lighting: mode });
    }),
    menuPointBelow(event)
  );
};
```
