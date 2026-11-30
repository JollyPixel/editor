// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import type { Dialog } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/icon";
import { formatBytes } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  isProjectArchive,
  slugFromArchive
} from "../projectSlug.ts";
import {
  ProjectNameController,
  projectNameStyles
} from "./ProjectNameController.ts";

// CONSTANTS
const kNotAnArchive = "Pick a .zip archive exported from a studio.";

export interface ImportProjectRequest {
  taken: readonly string[];
  import(slug: string, archive: File): Promise<void>;
}

@customElement("studio-import-project")
export class ImportProjectDialog extends LitElement {
  static override styles = [projectNameStyles, css`
    .drop {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-3);
      padding: var(--jolly-space-4);
      border: 1px dashed var(--jolly-border-strong);
      border-radius: var(--jolly-radius-md);
      background: var(--jolly-surface-sunken);
      color: var(--jolly-text-muted);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }

    .drop:hover,
    .drop[data-over] {
      border-color: var(--jolly-accent-fill);
      background: color-mix(
        in oklab,
        var(--jolly-accent-fill) 14%,
        var(--jolly-surface-sunken)
      );
    }

    .drop:focus-visible {
      outline: 2px solid var(--jolly-focus-ring);
      outline-offset: 1px;
    }

    .drop strong {
      display: block;
      color: var(--jolly-text);
    }

    .drop jolly-icon,
    .archive jolly-icon {
      flex: none;

      --jolly-icon-size: 22px;
    }

    .archive {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-3);
      padding: var(--jolly-space-2) var(--jolly-space-3);
      border-radius: var(--jolly-radius-md);
      background: var(--jolly-surface-sunken);
    }

    .file {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }

    .file strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .file span {
      color: var(--jolly-text-muted);
    }
  `];

  @state()
  declare _archive: File | null;

  @state()
  declare _notAnArchive: boolean;

  @state()
  declare _over: boolean;

  @query("jolly-dialog")
  declare _dialog: Dialog;

  @query("input[type=file]")
  declare _picker: HTMLInputElement;

  #name = new ProjectNameController(this);
  #import: ImportProjectRequest["import"] | null = null;

  constructor() {
    super();
    this._archive = null;
    this._notAnArchive = false;
    this._over = false;
  }

  async open(
    request: ImportProjectRequest
  ): Promise<void> {
    this.#import = request.import;
    this.#name.start({
      slug: "",
      taken: request.taken
    });
    this._archive = null;
    this._notAnArchive = false;
    this._picker.value = "";
    await this.updateComplete;
    await this._dialog.showModal();
  }

  override render(): TemplateResult {
    const pending = this.#name.pending;

    return html`
      <jolly-dialog
        heading="Import project"
        icon="import"
        intent="info"
        .dismissible=${!pending}
      >
        ${this._archive === null ? this.#dropZone() : this.#archiveRow(this._archive)}
        ${this._notAnArchive ? html`
          <p class="refusal" role="alert">${kNotAnArchive}</p>
        ` : nothing}
        <input
          type="file"
          accept=".zip,application/zip"
          hidden
          @change=${this.#onPick}
        >
        ${this.#name.field()}
        <jolly-button
          slot="actions"
          ?disabled=${pending}
          @click=${() => this._dialog.close()}
        >Cancel</jolly-button>
        <jolly-button
          slot="actions"
          variant="accent"
          ?disabled=${this._archive === null || !this.#name.ready}
          @click=${this.#submit}
        >${pending ? "Importing…" : "Import"}</jolly-button>
      </jolly-dialog>
    `;
  }

  #dropZone(): TemplateResult {
    return html`
      <button
        type="button"
        class="drop"
        ?data-over=${this._over}
        @click=${() => this._picker.click()}
        @dragover=${this.#onDragOver}
        @dragleave=${this.#onDragLeave}
        @drop=${this.#onDrop}
      >
        <jolly-icon name="import"></jolly-icon>
        <span>
          <strong>Drop a .zip archive</strong>
          exported from a studio, or click to browse.
        </span>
      </button>
    `;
  }

  #archiveRow(
    archive: File
  ): TemplateResult {
    return html`
      <div class="archive">
        <jolly-icon name="import"></jolly-icon>
        <span class="file">
          <strong>${archive.name}</strong>
          <span>${formatBytes(archive.size)}</span>
        </span>
        <jolly-button
          ?disabled=${this.#name.pending}
          @click=${() => this._picker.click()}
        >Change…</jolly-button>
      </div>
    `;
  }

  #take(
    archive: File | undefined
  ): void {
    if (archive === undefined) {
      return;
    }

    this._notAnArchive = !isProjectArchive(archive.name);
    if (!this._notAnArchive) {
      this.#name.suggest(slugFromArchive(archive.name));
      this._archive = archive;
    }
  }

  readonly #onPick = (): void => {
    this.#take(this._picker.files?.[0]);
  };

  readonly #onDragOver = (
    event: DragEvent
  ): void => {
    event.preventDefault();
    this._over = true;
  };

  readonly #onDragLeave = (
    event: DragEvent
  ): void => {
    const zone = event.currentTarget;
    const to = event.relatedTarget;
    if (!(zone instanceof Node && to instanceof Node && zone.contains(to))) {
      this._over = false;
    }
  };

  readonly #onDrop = (
    event: DragEvent
  ): void => {
    event.preventDefault();
    this._over = false;
    this.#take(event.dataTransfer?.files[0]);
  };

  readonly #submit = async(): Promise<void> => {
    const archive = this._archive;
    const importArchive = this.#import;
    if (archive === null || importArchive === null) {
      return;
    }

    if (await this.#name.submit((slug) => importArchive(slug, archive))) {
      this._dialog.close();
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-import-project": ImportProjectDialog;
  }
}
