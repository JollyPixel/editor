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
import { MIN_PASSWORD_LENGTH } from "@jolly-pixel/accounts";
import "@jolly-pixel/ui/elements/button";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { desktop } from "../desktop.ts";

@customElement("desktop-owner-form")
export class OwnerForm extends LitElement {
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

    p {
      margin: 0;
    }

    label {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-1);
    }

    input {
      padding: var(--jolly-space-2);
      border: 1px solid var(--jolly-border);
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-control-bg);
      color: var(--jolly-text);
      font: inherit;
    }

    input:focus-visible {
      outline: 2px solid var(--jolly-focus-ring);
      outline-offset: 1px;
    }

    .hint {
      color: var(--jolly-text-muted);
    }

    .error {
      color: var(--jolly-danger);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `;

  @state()
  declare _error: string | null;

  @state()
  declare _pending: boolean;

  @query("input[name=username]")
  declare _username: HTMLInputElement | null;

  @query("input[name=password]")
  declare _password: HTMLInputElement | null;

  @query("input[name=confirmation]")
  declare _confirmation: HTMLInputElement | null;

  constructor() {
    super();
    this._error = null;
    this._pending = false;
  }

  protected override firstUpdated(): void {
    this._username?.focus();
  }

  override render(): TemplateResult {
    return html`
      <form aria-label="Create the owner" @submit=${this.#create}>
        <p class="hint">
          Create the account that owns the local server. Its password also
          signs you in from a browser, and the studio asks for it before
          sensitive changes.
        </p>
        <label>
          <span>Username</span>
          <input
            name="username"
            autocomplete="username"
            required
            ?disabled=${this._pending}
          >
        </label>
        <label>
          <span>Password</span>
          <input
            name="password"
            type="password"
            autocomplete="new-password"
            minlength=${MIN_PASSWORD_LENGTH}
            required
            ?disabled=${this._pending}
          >
        </label>
        <label>
          <span>Confirm password</span>
          <input
            name="confirmation"
            type="password"
            autocomplete="new-password"
            required
            ?disabled=${this._pending}
          >
        </label>
        ${this._error === null ? nothing : html`
          <p class="error" role="alert">${this._error}</p>
        `}
        <div class="actions">
          <jolly-button
            type="submit"
            variant="accent"
            ?disabled=${this._pending}
          >Create owner</jolly-button>
        </div>
      </form>
    `;
  }

  async #create(
    event: SubmitEvent
  ): Promise<void> {
    event.preventDefault();
    const username = this._username?.value ?? "";
    const password = this._password?.value ?? "";
    if (password !== this._confirmation?.value) {
      this._error = "The passwords do not match.";
      this._confirmation?.select();

      return;
    }

    this._error = null;
    this._pending = true;
    try {
      await desktop.localServer.createOwner(username, password);
    }
    catch (error) {
      this._error = errorMessage(error);
    }
    finally {
      this._pending = false;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "desktop-owner-form": OwnerForm;
  }
}
