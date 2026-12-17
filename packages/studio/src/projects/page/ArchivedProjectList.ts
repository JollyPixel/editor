// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query
} from "lit/decorators.js";
import type { ArchivedProjectSummary } from "@jolly-pixel/server";
import type { ContextMenuEntry } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  projectTile,
  projectTileStyles
} from "../projectTile.ts";
import { archivedDetail } from "./archivedDetail.ts";
import type { ProjectActions } from "./ProjectActions.ts";
import { projectRowStyles } from "./projectRow.styles.ts";

// CONSTANTS
const kDownloadEntry: ContextMenuEntry = {
  id: "download",
  label: "Download",
  icon: "export"
};
const kArchivedMenu: readonly ContextMenuEntry[] = [
  kDownloadEntry,
  "separator",
  {
    id: "delete",
    label: "Delete…",
    icon: "trash",
    intent: "danger"
  }
];
const kDeletedMenu: readonly ContextMenuEntry[] = [kDownloadEntry];

@customElement("studio-archived-projects")
export class ArchivedProjectList extends LitElement {
  static override styles = [
    projectTileStyles,
    projectRowStyles,
    css`
      :host {
        display: block;
        flex: none;
      }

      summary {
        display: flex;
        align-items: center;
        gap: var(--jolly-space-1);
        width: fit-content;
        padding: var(--jolly-space-1);
        border-radius: var(--projects-radius);
        color: var(--jolly-text-muted);
        list-style: none;
        cursor: pointer;
      }

      summary::-webkit-details-marker {
        display: none;
      }

      summary:hover {
        color: var(--jolly-text);
      }

      summary:focus-visible {
        outline: 2px solid var(--jolly-focus-ring);
        outline-offset: 1px;
      }

      summary jolly-icon {
        --jolly-icon-size: 12px;
      }

      details[open] summary jolly-icon {
        transform: rotate(90deg);
      }

      .group {
        max-height: 40vh;
        margin-top: 6px;
        overflow: auto;
      }
    `
  ];

  @property({ attribute: false })
  declare archives: readonly ArchivedProjectSummary[];

  @property({ attribute: false })
  declare actions: ProjectActions;

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"];

  #menuArchive: ArchivedProjectSummary | null = null;

  constructor() {
    super();
    this.archives = [];
  }

  override render(): TemplateResult {
    return html`
      <details>
        <summary>
          <jolly-icon name="chevron"></jolly-icon>
          Archived (${this.archives.length})
        </summary>
        <div class="group" role="group" aria-label="Archived">
          ${this.archives.map((archive) => this.#row(archive))}
        </div>
      </details>
      <jolly-context-menu
        label="Archived project actions"
        align="end"
        @jolly-context-action=${this.#onMenuAction}
      ></jolly-context-menu>
    `;
  }

  #row(
    archive: ArchivedProjectSummary
  ): TemplateResult {
    const { slug } = archive;

    return html`
      <section
        aria-label=${slug}
        data-archived=${slug}
        data-closed
      >
        ${projectTile(slug)}
        <span class="name">
          <span class="slug">${slug}</span>
          <span class="detail">${archivedDetail(archive)}</span>
        </span>
        <jolly-button
          class="more"
          icon="more"
          icon-only
          label="More actions for ${slug}"
          aria-haspopup="menu"
          @click=${(event: MouseEvent) => this.#openMenu(event, archive)}
        ></jolly-button>
        <jolly-button
          @click=${() => void this.actions.restoreArchived(archive)}
        >Restore</jolly-button>
      </section>
    `;
  }

  #openMenu(
    event: MouseEvent,
    archive: ArchivedProjectSummary
  ): void {
    if (event.currentTarget instanceof HTMLElement) {
      this.#menuArchive = archive;
      this._menu.items = archive.expiresAt === null ?
        kArchivedMenu :
        kDeletedMenu;
      this._menu.openBelow(event.currentTarget);
    }
  }

  readonly #onMenuAction = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    if (this.#menuArchive === null) {
      return;
    }
    switch (event.detail.id) {
      case "download":
        void this.actions.downloadArchived(this.#menuArchive);
        break;
      case "delete":
        void this.actions.removeArchived(this.#menuArchive);
        break;
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-archived-projects": ArchivedProjectList;
  }
}
