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
  type Tree
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/message";
import "@jolly-pixel/ui/elements/tree";

// Import Internal Dependencies
import "../../app/sceneIcons.ts";
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { TemplatesController } from "./TemplatesController.ts";

export class TemplatesPanel extends LitElement {
  #templates = new TemplatesController(this, {
    beginRename: (id) => {
      void this.#beginRename(id);
    }
  });

  #menu = new ContextMenuController(
    () => this.#contextMenu(),
    (id) => this.#templates.openMenu(id)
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
      padding-block: var(--jolly-space-1, 4px);
      padding-inline:
        var(--jolly-field-inset-start, var(--jolly-space-1, 4px))
        var(--jolly-field-inset-end, 0);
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
    this.#templates.attach(editing);
  }

  readonly #openPaneMenu = (
    event: MouseEvent
  ): void => {
    this.#menu.open(this.#templates.paneMenu(), menuPointBelow(event));
  };

  override render(): TemplateResult {
    const templates = this.#templates;

    return html`
      <div class="actions">
        <jolly-button
          icon="plus"
          aria-haspopup="menu"
          @click=${this.#openPaneMenu}
        >Add</jolly-button>
      </div>
      ${templates.empty ? html`
        <jolly-message>
          No templates yet. Right-click an actor and pick Create template, or add one here.
        </jolly-message>
      ` : html`
        <jolly-tree
          renamable
          indent-guides
          reserve-toggle="tree"
          .nodes=${templates.nodes}
          .expanded=${templates.expanded}
          @jolly-activate=${templates.handleActivate}
          @jolly-rename=${templates.handleRename}
          @jolly-context-request=${this.#menu.onContextRequest}
        ></jolly-tree>
      `}
      <jolly-context-menu
        label="Template actions"
        @jolly-context-action=${this.#menu.onContextAction}
      ></jolly-context-menu>
    `;
  }

  async #beginRename(
    id: string
  ): Promise<void> {
    await this.updateComplete;
    const tree: Tree | null = this.renderRoot.querySelector("jolly-tree");
    await tree?.updateComplete;
    tree?.beginRename(id);
  }

  #contextMenu(): ContextMenu {
    const menu = this.renderRoot.querySelector("jolly-context-menu");
    if (menu === null) {
      throw new Error("TemplatesPanel: the context menu is not rendered.");
    }

    return menu;
  }
}

customElements.define("jolly-scene-templates", TemplatesPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-templates": TemplatesPanel;
  }
}
