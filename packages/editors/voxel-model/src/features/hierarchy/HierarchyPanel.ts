// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import { query } from "lit/decorators.js";
import {
  type ContextMenu,
  type Tree,
  ContextMenuController,
  LazyTemplate
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/folder";
import "@jolly-pixel/ui/elements/tree";

// Import Internal Dependencies
import "./hierarchyIcons.ts";
import "./ShapeField.ts";
import {
  HierarchyController,
  type HierarchyEditing
} from "./HierarchyController.ts";
import type {
  ShapeField,
  ShapeFieldEditing
} from "./ShapeField.ts";

// CONSTANTS
export const SHOW_MATERIAL_EVENT = "show-material";
export const SHOW_TEXTURE_EVENT = "show-texture";

export class HierarchyPanel extends LitElement {
  #dialogs = new LazyTemplate(this, () => Promise.all([
    import("../../shared/dialogs/NameDialog.ts"),
    import("./dialogs/HierarchyDuplicateDialog.ts"),
    import("../../shared/dialogs/DeleteDialog.ts")
  ]));

  #tree = new HierarchyController(this, {
    promptName: (context) => this.#dialogs
      .query("jolly-model-editor-name-dialog")
      .then((dialog) => dialog.open(context)),
    promptDuplicate: (context) => this.#dialogs
      .query("jolly-model-editor-duplicate-dialog")
      .then((dialog) => dialog.open(context)),
    promptDelete: (context) => this.#dialogs
      .query("jolly-model-editor-delete-dialog")
      .then((dialog) => dialog.open(context)),
    beginRename: (id) => this.tree.beginRename(id),
    showMaterial: () => this.dispatchEvent(
      new CustomEvent(SHOW_MATERIAL_EVENT, {
        bubbles: true,
        composed: true
      })
    )
  });

  #menu = new ContextMenuController(
    () => this.rowMenu,
    (id) => this.#tree.openMenu(id)
  );

  @query("jolly-tree")
  declare private tree: Tree;

  @query("jolly-context-menu")
  declare private rowMenu: ContextMenu;

  @query("jolly-model-editor-shape")
  declare private shapeField: ShapeField;

  static override styles = css`
    :host {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
    }

    .hierarchy {
      flex: 1 1 auto;
      min-height: 0;
    }

    jolly-folder::part(header) {
      font-size: calc(var(--jolly-font-size, 11px) + 2px);
    }

    jolly-tree {
      --jolly-tree-icon-size: 16px;
      --jolly-icon-ink-strength: 100%;

      flex: 1 1 auto;
      overflow: auto;
      padding-inline: var(--jolly-space-1, 4px);
    }

    jolly-tree::part(grip) {
      display: none;
    }

    .geometry {
      flex: 0 0 auto;
    }

    .geometry[hidden] {
      display: none;
    }
  `;

  attach(
    editing: HierarchyEditing & ShapeFieldEditing
  ): void {
    this.#tree.attach(editing);
    void this.updateComplete.then(() => this.shapeField.attach(editing));
  }

  readonly #showTexture = (): void => {
    this.dispatchEvent(new CustomEvent(SHOW_TEXTURE_EVENT, {
      bubbles: true,
      composed: true
    }));
  };

  override render(): TemplateResult {
    const editable = this.#tree.editable && this.#tree.writable;

    return html`
      <jolly-folder
        class="hierarchy"
        key="hierarchy"
        label="Hierarchy"
        .collapsible=${false}
        flush
      >
        ${this.#tree.editable ? this.#renderActions() : this.#renderLock()}
        <jolly-tree
          .nodes=${this.#tree.nodes}
          .selected=${this.#tree.selected}
          .expanded=${this.#tree.expanded}
          .validateRename=${this.#tree.validateRename}
          indent-guides
          ?reorderable=${editable}
          ?row-drag=${editable}
          ?renamable=${editable}
          @jolly-activate=${this.#tree.handleActivate}
          @jolly-activate-swatch=${this.#tree.handleActivateSwatch}
          @jolly-context-request=${this.#menu.onContextRequest}
          @jolly-select=${this.#tree.handleSelect}
          @jolly-toggle-expand=${this.#tree.handleToggleExpand}
          @jolly-toggle-visible=${this.#tree.handleToggleVisible}
          @jolly-toggle-lock=${this.#tree.handleToggleLock}
          @jolly-rename=${this.#tree.handleRename}
          @jolly-reparent=${this.#tree.handleReparent}
        ></jolly-tree>
      </jolly-folder>
      <jolly-folder
        class="geometry"
        key="geometry"
        label="Geometry"
        ?hidden=${!this.#tree.showsGeometry}
      >
        <jolly-model-editor-shape></jolly-model-editor-shape>
      </jolly-folder>
      ${this.#dialogs.render(() => html`
        <jolly-model-editor-name-dialog></jolly-model-editor-name-dialog>
        <jolly-model-editor-duplicate-dialog></jolly-model-editor-duplicate-dialog>
        <jolly-model-editor-delete-dialog></jolly-model-editor-delete-dialog>
      `)}
      <jolly-context-menu
        label="Hierarchy actions"
        @jolly-context-action=${this.#menu.onContextAction}
      ></jolly-context-menu>
    `;
  }

  #renderLock(): TemplateResult {
    return html`
      <jolly-button
        slot="actions"
        icon="lock"
        icon-only
        label="Edit hierarchy"
        title="Open Texture to edit the hierarchy"
        @click=${this.#showTexture}
      ></jolly-button>
    `;
  }

  #renderActions(): TemplateResult {
    const { writable } = this.#tree;
    const actOnSelection = writable && this.#tree.hasSelection;

    return html`
      <jolly-button
        slot="actions"
        icon="plus"
        icon-only
        label="Add Block"
        title="Add Block"
        ?disabled=${!writable}
        @click=${this.#tree.addBlock}
      ></jolly-button>
      <jolly-button
        slot="actions"
        icon="folder-add"
        icon-only
        label="Add Folder"
        title="Add Folder"
        ?disabled=${!writable}
        @click=${this.#tree.addFolder}
      ></jolly-button>
      <jolly-button
        slot="actions"
        icon="duplicate"
        icon-only
        label="Duplicate"
        title=${this.#tree.actionTitle("Duplicate", "edit.duplicate")}
        ?disabled=${!actOnSelection}
        @click=${this.#tree.duplicateSelected}
      ></jolly-button>
      <jolly-button
        slot="actions"
        icon="trash"
        icon-only
        label="Delete"
        title=${this.#tree.actionTitle("Delete", "edit.delete")}
        ?disabled=${!actOnSelection}
        @click=${this.#tree.deleteSelected}
      ></jolly-button>
    `;
  }
}

customElements.define("jolly-model-editor-hierarchy", HierarchyPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-model-editor-hierarchy": HierarchyPanel;
  }
}
