// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  ContextMenuController,
  menuPointBelow,
  type ContextMenu,
  type JollyChangeDetail,
  type Search,
  type Tree
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/search";
import "@jolly-pixel/ui/elements/tree";

// Import Internal Dependencies
import "../../app/sceneIcons.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { HierarchyController } from "./HierarchyController.ts";

export class HierarchyPanel extends LitElement {
  #tree = new HierarchyController(this, {
    beginRename: (id) => {
      void this.#showRows([id], (tree) => tree.beginRename(id));
    },
    reveal: (id) => {
      void this.#showRows([id], (tree) => tree.reveal(id));
    },
    show: (ids) => {
      void this.#showRows(ids);
    },
    showPane: () => {
      const pane = this.closest("jolly-pane");
      if (pane !== null) {
        this.closest("jolly-dock-layout")?.showPane(pane.layoutKey);
      }
    }
  });

  #menu = new ContextMenuController(
    () => this.#contextMenu(),
    (id) => this.#tree.openMenu(id)
  );

  #filter = "";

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
      padding-block: var(--jolly-space-1, 4px);
      padding-inline:
        var(--jolly-field-inset-start, var(--jolly-space-1, 4px))
        var(--jolly-field-inset-end, 0);
    }

    .tree-options {
      margin-inline-start: auto;
    }

    jolly-search {
      margin-block-end: var(--jolly-space-1, 4px);
      margin-inline:
        var(--jolly-field-inset-start, var(--jolly-space-1, 4px))
        var(--jolly-field-inset-end, 0);
    }

    .isolation {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
      background: var(--jolly-surface-raised);
      border-block-end: 1px solid var(--jolly-border);
    }

    .isolation .name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    jolly-tree {
      --jolly-tree-icon-size: 16px;
      --jolly-icon-ink-strength: 100%;

      flex: 1 1 auto;
      overflow: auto;
      padding-inline:
        var(--jolly-field-inset-start, var(--jolly-space-1, 4px))
        var(--jolly-field-inset-end, 0);
    }
  `;

  attach(
    editing: SceneEditing
  ): void {
    this.#tree.attach(editing);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("keydown", this.#onKeyDown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("keydown", this.#onKeyDown);
  }

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    const isFindChord = (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "f";
    if (!event.defaultPrevented && isFindChord) {
      event.preventDefault();
      void this.#searchElement()?.open();
    }
  };

  readonly #onSearchInput = (
    event: CustomEvent<JollyChangeDetail<string>>
  ): void => {
    this.#filter = event.detail.value;
    this.requestUpdate();
  };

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
      ${this.#renderIsolation()}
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
      <jolly-search
        label="Search hierarchy"
        placeholder="Search actors"
        @jolly-input=${this.#onSearchInput}
      ></jolly-search>
      <jolly-tree
        multiple
        ?reorderable=${reorderable}
        ?row-drag=${reorderable}
        indent-guides
        toggle-style="box"
        reserve-toggle="tree"
        renamable
        .filter=${this.#filter}
        .nodes=${this.#tree.nodes}
        .selected=${this.#tree.selected}
        .expanded=${this.#tree.expanded}
        .acceptDrop=${this.#tree.acceptDrop}
        @jolly-select=${this.#tree.handleSelect}
        @jolly-toggle-expand=${this.#tree.handleToggleExpand}
        @jolly-toggle-visible=${this.#tree.handleToggleVisible}
        @jolly-toggle-lock=${this.#tree.handleToggleLock}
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

  #renderIsolation(): TemplateResult | typeof nothing {
    const name = this.#tree.isolatedTemplate;
    if (name === null) {
      return nothing;
    }

    return html`
      <div class="isolation" role="status">
        <jolly-icon name="actor-template"></jolly-icon>
        <span class="name" title=${name}>Editing template ${name}</span>
        <jolly-button @click=${this.#tree.leaveTemplate}>Done</jolly-button>
      </div>
    `;
  }

  #treeElement(): Tree | null {
    return this.renderRoot.querySelector("jolly-tree");
  }

  #searchElement(): Search | null {
    return this.renderRoot.querySelector("jolly-search");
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
      this.#searchElement()?.clear();
      await this.updateComplete;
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
