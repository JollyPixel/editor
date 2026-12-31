// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import {
  AccountsRequestError,
  type Account,
  type AccountsFailureCode,
  type AccountsRoutesClient
} from "@jolly-pixel/accounts";
import {
  DialogRequest,
  type Dialog
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/dialog";

// Import Internal Dependencies
import { accountFormStyles } from "./accountForm.styles.ts";
import { withDialog } from "./withDialog.ts";

// CONSTANTS
const kFailureMessages: Partial<Record<AccountsFailureCode, string>> = {
  "invalid-credentials": "Wrong password.",
  throttled: "Too many failed attempts. Try again later.",
  unauthenticated: "Your session has ended. Sign in again."
};

@customElement("studio-password")
export class PasswordDialog extends LitElement {
  static override styles = accountFormStyles;

  static ask(
    accounts: AccountsRoutesClient<Account>
  ): Promise<string | null> {
    return withDialog(
      new PasswordDialog(accounts),
      (dialog) => dialog.open()
    );
  }

  @state()
  declare _error: string | null;

  @state()
  declare _pending: boolean;

  @query("jolly-dialog")
  declare _dialog: Dialog;

  @query("input")
  declare _password: HTMLInputElement;

  #accounts: AccountsRoutesClient<Account>;
  #request = new DialogRequest<string>(this, {
    dialog: () => this._dialog,
    focus: () => this._password
  });

  constructor(
    accounts: AccountsRoutesClient<Account>
  ) {
    super();
    this.#accounts = accounts;
    this._error = null;
    this._pending = false;
  }

  open(): Promise<string | null> {
    return this.#request.open();
  }

  override render(): TemplateResult {
    return html`
      <jolly-dialog
        heading="Enter your password"
        icon="lock"
        size="sm"
        .dismissible=${!this._pending}
      >
        <form
          class="account-form"
          @submit=${this.#onSubmit}
          @keydown=${this.#onKeyDown}
        >
          <p class="account-notice">This change needs your password again.</p>
          <label>
            <span>Password</span>
            <input
              name="password"
              type="password"
              autocomplete="current-password"
              required
              ?disabled=${this._pending}
            >
          </label>
          ${this._error === null ? nothing : html`
            <p class="account-error" role="alert">${this._error}</p>
          `}
        </form>
        <jolly-button
          slot="actions"
          data-action="cancel"
          ?disabled=${this._pending}
          @click=${() => this.#request.cancel()}
        >Cancel</jolly-button>
        <jolly-button
          slot="actions"
          variant="accent"
          data-action="submit"
          ?disabled=${this._pending}
          @click=${this.#submit}
        >Confirm</jolly-button>
      </jolly-dialog>
    `;
  }

  #onSubmit(
    event: SubmitEvent
  ): void {
    event.preventDefault();
    void this.#submit();
  }

  #onKeyDown(
    event: KeyboardEvent
  ): void {
    if (event.key === "Enter") {
      event.preventDefault();
      void this.#submit();
    }
  }

  async #submit(): Promise<void> {
    if (this._pending || !this._password.reportValidity()) {
      return;
    }

    this._pending = true;
    this._error = null;
    try {
      this.#request.confirm(
        await this.#accounts.confirm(this._password.value)
      );
    }
    catch (error) {
      this._error = error instanceof AccountsRequestError ?
        kFailureMessages[error.code] ?? error.message :
        "The studio could not be reached.";
    }
    finally {
      this._pending = false;
    }
    if (this._error !== null) {
      await this.updateComplete;
      this._password.select();
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-password": PasswordDialog;
  }
}
