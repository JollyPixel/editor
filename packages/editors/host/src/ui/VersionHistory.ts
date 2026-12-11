// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult
} from "lit";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  ToolbarPicker,
  toolbarPickerStyles
} from "./ToolbarPicker.ts";
import type { VersionEntry } from "./versionEntries.ts";
import "./toolbarIcons.ts";

export class VersionHistory extends LitElement {
  static override properties: PropertyDeclarations = {
    entries: { attribute: false },
    viewing: { attribute: false },
    canSave: { type: Boolean, attribute: "can-save" },
    disabled: { type: Boolean, reflect: true }
  };

  static override styles = [
    toolbarPickerStyles,
    css`
      :host {
        display: inline-flex;
        flex: none;
      }

      .trigger {
        --jolly-icon-size: 12px;

        padding-inline: var(--jolly-space-2, 8px);
        background: var(--jolly-control-bg, #2a313d);
      }

      .count {
        color: var(--jolly-text-muted, #9aa3b0);
      }

      .row {
        align-items: flex-start;
      }

      .dot {
        flex: none;
        box-sizing: border-box;
        width: 8px;
        height: 8px;
        margin-top: 4px;
        border: 1.5px solid var(--jolly-text-muted, #9aa3b0);
        border-radius: 50%;
      }

      .row[aria-current="true"] .dot {
        border-color: var(--jolly-accent-fill, #3b64e6);
        background: var(--jolly-accent-fill, #3b64e6);
      }

      .restore-point .dot {
        border-style: dashed;
      }

      .text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }

      .label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .detail {
        overflow: hidden;
        font-size: 0.9em;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .footer {
        display: flex;
        justify-content: flex-end;
        padding-top: var(--jolly-space-1, 4px);
        border-top: 1px solid var(--jolly-divider, #3d4654);
      }

      @container (width < 560px) {
        .trigger .caption {
          display: none;
        }
      }
    `
  ];

  declare entries: readonly VersionEntry[];
  declare viewing: string | null;
  declare canSave: boolean;
  declare disabled: boolean;

  #picker = new ToolbarPicker(this, {
    openOnHover: {},
    closeOnHoverLeave: {}
  });

  constructor() {
    super();
    this.entries = [];
    this.viewing = null;
    this.canSave = false;
    this.disabled = false;
  }

  override render(): TemplateResult {
    const count = this.entries.filter(
      (entry) => entry.name !== null && !entry.restorePoint
    ).length;

    return html`
      ${this.#picker.renderTrigger("Version history", this.disabled, html`
        <jolly-icon name="history"></jolly-icon>
        <span class="caption">History</span>
        ${count === 0 ? nothing : html`<span class="count">${count}</span>`}
      `)}
      ${this.#picker.renderPopover("Version history", html`
        <div class="rows">
          ${this.entries.map((entry) => this.#renderEntry(entry))}
        </div>
        <div class="footer">
          <jolly-button
            id="save-version"
            icon="version-save"
            variant="accent"
            ?disabled=${!this.canSave}
            @click=${this.#onSave}
          >Save version</jolly-button>
        </div>
      `)}
    `;
  }

  #renderEntry(
    entry: VersionEntry
  ): TemplateResult {
    return html`
      <button
        class=${entry.restorePoint ? "row restore-point" : "row"}
        type="button"
        data-version=${entry.name ?? ""}
        aria-current=${entry.name === this.viewing ? "true" : nothing}
        @click=${() => this.#picker.pick(entry.name, this.viewing)}
      >
        <span class="dot"></span>
        <span class="text">
          <span class="label">${entry.label}</span>
          <span class="detail muted">${entry.detail}</span>
        </span>
      </button>
    `;
  }

  readonly #onSave = (): void => {
    this.#picker.close();
    this.dispatchEvent(new CustomEvent("jolly-save"));
  };
}

customElements.define("jolly-editor-version-history", VersionHistory);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-version-history": VersionHistory;
  }
}
