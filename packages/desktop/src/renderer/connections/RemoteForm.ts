// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query,
  state
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/text";
import type { Text } from "@jolly-pixel/ui/elements/text";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  RemoteServer,
  RemoteServerDraft
} from "../../preload/api.ts";
import { desktop } from "../desktop.ts";

// CONSTANTS
const kCloseEvent = "remote-form-close";

interface FieldInput {
  value: string;
}

@customElement("desktop-remote-form")
export class RemoteForm extends LitElement {
  static override styles = css`
    form {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-2);
      padding: var(--jolly-space-2);
      border: 1px solid var(--jolly-border);
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-surface-raised);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--jolly-space-2);
    }
  `;

  @property({ attribute: false })
  declare remote: RemoteServer | null;

  @state()
  declare _draft: RemoteServerDraft;

  @state()
  declare _error: string | null;

  @query("#server-label")
  declare _label: Text | null;

  constructor() {
    super();
    this.remote = null;
    this._draft = {
      label: "",
      url: ""
    };
    this._error = null;
  }

  protected override willUpdate(
    changedProperties: PropertyValues<this>
  ): void {
    if (changedProperties.has("remote")) {
      this._draft = {
        label: this.remote?.label ?? "",
        url: this.remote?.url ?? ""
      };
      this._error = null;
    }
  }

  protected override firstUpdated(): void {
    this._label?.select();
  }

  override render(): TemplateResult {
    return html`
      <form
        aria-label=${this.remote === null ?
          "Add server" :
          `Edit ${this.remote.label}`}
        @submit=${this.#save}
      >
        <jolly-text
          id="server-label"
          label="Label"
          placeholder="Team studio"
          .value=${this._draft.label}
          @jolly-input=${(event: CustomEvent<FieldInput>) => {
            this.#edit("label", event.detail.value);
          }}
        ></jolly-text>
        <jolly-text
          id="server-url"
          label="URL"
          placeholder="https://studio.example.com/"
          .value=${this._draft.url}
          .error=${this._error}
          @jolly-input=${(event: CustomEvent<FieldInput>) => {
            this.#edit("url", event.detail.value);
          }}
        ></jolly-text>
        <div class="actions">
          <jolly-button @click=${this.#close}>Cancel</jolly-button>
          <jolly-button type="submit" variant="accent">Save</jolly-button>
        </div>
      </form>
    `;
  }

  #edit(
    field: keyof RemoteServerDraft,
    value: string
  ): void {
    this._draft = {
      ...this._draft,
      [field]: value
    };
  }

  async #save(
    event: SubmitEvent
  ): Promise<void> {
    event.preventDefault();
    try {
      if (this.remote === null) {
        await desktop.remotes.add(this._draft);
      }
      else {
        await desktop.remotes.update(this.remote.id, this._draft);
      }
      this.#close();
    }
    catch (error) {
      this._error = errorMessage(error);
    }
  }

  #close(): void {
    this.dispatchEvent(new Event(kCloseEvent));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "desktop-remote-form": RemoteForm;
  }
}
