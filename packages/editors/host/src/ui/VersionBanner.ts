// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type PropertyDeclarations,
  type TemplateResult
} from "lit";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import "./toolbarIcons.ts";

export class VersionBanner extends LitElement {
  static override properties: PropertyDeclarations = {
    label: { type: String },
    detail: { type: String },
    canRestore: { type: Boolean, attribute: "can-restore" },
    canDelete: { type: Boolean, attribute: "can-delete" },
    disabled: { type: Boolean, reflect: true }
  };

  static override styles = css`
    :host {
      display: flex;
      flex: 0 1 auto;
      align-items: center;
      gap: var(--jolly-space-2, 8px);
      min-width: 0;
    }

    jolly-button {
      --jolly-control-height: var(--jolly-editor-toolbar-control-height);

      flex: none;
    }

    .read-only {
      --jolly-icon-size: 12px;

      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      color: var(--jolly-warning, #e0a43a);
      font-weight: 600;
      white-space: nowrap;
    }

    .tag {
      flex: none;
      font-weight: 600;
      white-space: nowrap;
    }

    .detail {
      overflow: hidden;
      min-width: 0;
      color: var(--jolly-text-muted, #9aa3b0);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @container (width < 560px) {
      .detail {
        display: none;
      }
    }

    @container (width < 360px) {
      .read-only .label {
        display: none;
      }
    }
  `;

  declare label: string;
  declare detail: string;
  declare canRestore: boolean;
  declare canDelete: boolean;
  declare disabled: boolean;

  constructor() {
    super();
    this.label = "";
    this.detail = "";
    this.canRestore = false;
    this.canDelete = false;
    this.disabled = false;
  }

  override render(): TemplateResult {
    return html`
      <span
        class="read-only"
        title="A saved version cannot be edited"
      ><jolly-icon name="lock"></jolly-icon><span class="label">Read-only</span></span>
      <span class="tag">${this.label}</span>
      <span class="detail">${this.detail}</span>
      <jolly-button
        id="back-to-current"
        icon="close"
        ?disabled=${this.disabled}
        @click=${this.#onBack}
      >Back to current</jolly-button>
      <jolly-button
        id="restore-version"
        icon="revert"
        variant="accent"
        ?disabled=${this.disabled || !this.canRestore}
        @click=${() => this.dispatchEvent(new CustomEvent("jolly-restore"))}
      >Restore this version</jolly-button>
      <jolly-button
        id="delete-version"
        icon="delete"
        icon-only
        variant="danger"
        label="Delete this version"
        title="Delete this version"
        ?disabled=${this.disabled || !this.canDelete}
        @click=${() => this.dispatchEvent(new CustomEvent("jolly-delete"))}
      ></jolly-button>
    `;
  }

  readonly #onBack = (): void => {
    this.dispatchEvent(new CustomEvent("jolly-change", {
      detail: { value: null }
    }));
  };
}

customElements.define("jolly-editor-version-banner", VersionBanner);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-version-banner": VersionBanner;
  }
}
