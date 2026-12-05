// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import {
  ContextMenuController,
  menuPointBelow,
  type ContextMenu,
  type SearchQuery,
  type Searchable,
  type Tree
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/tree";

// Import Internal Dependencies
import "../../app/sceneIcons.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { HierarchyController } from "./HierarchyController.ts";

export class HierarchyPanel extends LitElement implements Searchable {
  #tree = new HierarchyController(this, {
    beginRename: (id) => {
      void this.#showRows([id], (tree) => tree.beginRename(id));
    },
    reveal: (id) => {
      void this.#showRows([id], (tree) => tree.reveal(id));
    },
    show: (ids) => {
      void this.#showRows(ids);
    }
  });

  #menu = new ContextMenuController(
    () => this.#contextMenu(),
    (id) => this.#tree.openMenu(id)
  );

  static override styles = css`
    :host {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
    }

    .actions {
      display: flex;
      gap: var(--jolly-space-1, 4px);
      padding: var(--jolly-space-1, 4px);
    }

    .tree-options {
      margin-inline-start: auto;
    }

    jolly-tree {
      --jolly-tree-icon-size: 16px;
      --jolly-icon-ink-strength: 100%;

      flex: 1 1 auto;
      overflow: auto;
      padding-inline: var(--jolly-space-1, 4px);
    }
  `;

  attach(
    editing: SceneEditing
  ): void {
    this.#tree.attach(editing);
  }

  applySearch(
    query: SearchQuery
  ): number {
    return this.#treeElement()?.applySearch(query) ?? 0;
  }

  readonly #openAddMenu = (
    event: MouseEvent
  ): void => {
    this.#menu.open(this.#tree.addMenu(), menuPointBelow(event));
  };

  readonly #openTreeMenu = (
    event: MouseEvent
  ): void => {
    this.#menu.open(this.#tree.treeMenu(), menuPointBelow(event));
  };

  override render(): TemplateResult {
    const {
      hasSelection,
      canAdd,
      reorderable
    } = this.#tree;

    return html`
      <div class="actions">
        <jolly-button
          icon="plus"
          aria-haspopup="menu"
          ?disabled=${!canAdd}
          @click=${this.#openAddMenu}
        >Add</jolly-button>
        <jolly-button
          icon="duplicate"
          icon-only
          label="Duplicate"
          title="Duplicate"
          ?disabled=${!hasSelection}
          @click=${this.#tree.duplicateSelected}
        ></jolly-button>
        <jolly-button
          icon="trash"
          icon-only
          label="Delete"
          title="Delete"
          ?disabled=${!hasSelection}
          @click=${this.#tree.deleteSelected}
        ></jolly-button>
        <jolly-button
          class="tree-options"
          icon="tree-options"
          icon-only
          label="Tree options"
          title="Tree options"
          aria-haspopup="menu"
          @click=${this.#openTreeMenu}
        ></jolly-button>
      </div>
      <jolly-tree
        multiple
        ?reorderable=${reorderable}
        ?row-drag=${reorderable}
        indent-guides
        toggle-style="box"
        reserve-toggle="tree"
        renamable
        .nodes=${this.#tree.nodes}
        .selected=${this.#tree.selected}
        .expanded=${this.#tree.expanded}
        .acceptDrop=${this.#tree.acceptDrop}
        @jolly-select=${this.#tree.handleSelect}
        @jolly-toggle-expand=${this.#tree.handleToggleExpand}
        @jolly-toggle-visible=${this.#tree.handleToggleVisible}
        @jolly-rename=${this.#tree.handleRename}
        @jolly-reparent=${this.#tree.handleReparent}
        @jolly-context-request=${this.#menu.onContextRequest}
      ></jolly-tree>
      <jolly-context-menu
        label="Hierarchy actions"
        @jolly-context-action=${this.#menu.onContextAction}
      ></jolly-context-menu>
    `;
  }

  #treeElement(): Tree | null {
    return this.renderRoot.querySelector("jolly-tree");
  }

  async #showRows(
    ids: Iterable<string>,
    action: (tree: Tree) => void = () => undefined
  ): Promise<void> {
    await this.updateComplete;
    const tree = this.#treeElement();
    if (tree === null) {
      return;
    }

    await tree.updateComplete;
    if (filtersOutAny(tree, ids)) {
      this.closest("jolly-pane")?.clearSearch();
      await tree.updateComplete;
    }
    action(tree);
  }

  #contextMenu(): ContextMenu {
    const menu = this.renderRoot.querySelector("jolly-context-menu");
    if (menu === null) {
      throw new Error("HierarchyPanel: the context menu is not rendered.");
    }

    return menu;
  }
}

function filtersOutAny(
  tree: Tree,
  ids: Iterable<string>
): boolean {
  for (const id of ids) {
    if (tree.filtersOut(id)) {
      return true;
    }
  }

  return false;
}

customElements.define("jolly-scene-hierarchy", HierarchyPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-hierarchy": HierarchyPanel;
  }
}
