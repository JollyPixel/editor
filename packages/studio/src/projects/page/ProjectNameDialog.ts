// Import Third-party Dependencies
import {
  LitElement,
  html,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import type {
  Dialog,
  IconName,
  Text
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/dialog";

// Import Internal Dependencies
import {
  ProjectNameController,
  projectNameStyles,
  type ProjectNameStart
} from "./ProjectNameController.ts";

export interface ProjectNameRequest extends ProjectNameStart {
  heading: string;
  icon: IconName;
  confirmLabel: string;
  pendingLabel: string;
  submit(slug: string): Promise<void>;
}

@customElement("studio-project-name")
export class ProjectNameDialog extends LitElement {
  static override styles = projectNameStyles;

  @state()
  declare _request: ProjectNameRequest | null;

  @query("jolly-dialog")
  declare _dialog: Dialog;

  @query("jolly-text")
  declare _field: Text;

  #name = new ProjectNameController(this);

  constructor() {
    super();
    this._request = null;
  }

  async open(
    request: ProjectNameRequest
  ): Promise<void> {
    this._request = request;
    this.#name.start(request);
    await this.updateComplete;
    await this._dialog.showModal();
    this._field.select();
  }

  override render(): TemplateResult {
    const request = this._request;
    const pending = this.#name.pending;

    return html`
      <jolly-dialog
        heading=${request?.heading ?? ""}
        icon=${request?.icon ?? ""}
        intent="info"
        .dismissible=${!pending}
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
          ?disabled=${!this.#name.ready}
          @click=${this.#submit}
        >${pending ? request?.pendingLabel : request?.confirmLabel}</jolly-button>
      </jolly-dialog>
    `;
  }

  readonly #submit = async(): Promise<void> => {
    const request = this._request;
    if (
      request !== null &&
      await this.#name.submit((slug) => request.submit(slug))
    ) {
      this._dialog.close();
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-name": ProjectNameDialog;
  }
}
