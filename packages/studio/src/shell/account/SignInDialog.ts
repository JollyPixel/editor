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
import {
  AccountsRequestError,
  InvalidPasswordError,
  InvalidUsernameError,
  MIN_PASSWORD_LENGTH,
  type Account,
  type AccountsFailureCode,
  type AccountsRoutesClient,
  type Member,
  type RegistrationResult
} from "@jolly-pixel/accounts";
import {
  DialogRequest,
  type Dialog
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/dialog";

// CONSTANTS
const kRequestMessages: Partial<Record<AccountsFailureCode, string>> = {
  "invalid-credentials": "Wrong username or password.",
  "username-taken": "This username is taken.",
  "master-password-required": "This studio asks for its master password.",
  "invalid-master-password": "Wrong master password.",
  "account-pending": "Your access request awaits an admin's approval.",
  "access-requests-full": "Too many access requests await approval. Try again later.",
  "invitation-required": "This project takes new members on invitation only.",
  "invitation-not-found": "This invitation has expired, was already used or was revoked.",
  "invitation-refused": "This invitation cannot be used by this account.",
  "membership-required": "This account is not a member of this project.",
  throttled: "Too many failed attempts. Try again later."
};
const kMasterPasswordCodes = new Set<AccountsFailureCode>([
  "master-password-required",
  "invalid-master-password"
]);
const kRequestSent = "Request sent. Sign in once an admin approves it.";
const kJoinNotice = "You are signed in, but not a member of this project yet.";
const kInvitedNotice = "You are invited: sign in or create an account to join this project.";
const kInvitedJoinNotice = "You are invited: join to become a member of this project.";
const kModeLabels: Record<SignInMode, ModeLabels> = {
  login: {
    heading: "Sign in",
    switchTo: "Create an account",
    submit: "Sign in"
  },
  register: {
    heading: "Create an account",
    switchTo: "I have an account",
    submit: "Create account"
  },
  join: {
    heading: "Join this project",
    switchTo: "Use another account",
    submit: "Join"
  }
};

export type SignInMode = "login" | "register" | "join";

export type SignInOutcome<TAccount extends Account = Member> =
  | RegistrationResult<TAccount>
  | {
    status: "dismissed";
  };

interface ModeLabels {
  heading: string;
  switchTo: string;
  submit: string;
}

@customElement("studio-sign-in")
export class SignInDialog<TAccount extends Account = Member> extends LitElement {
  static override styles = css`
    .sign-in-form {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      align-items: center;
      gap: var(--jolly-row-gap, 4px) var(--jolly-space-2);
    }

    .sign-in-form label {
      display: contents;
      color: var(--jolly-text-muted);
    }

    .sign-in-form input {
      height: var(--jolly-control-height, 20px);
      padding: 0 var(--jolly-space-1);
      border: 0;
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-control-bg);
      color: var(--jolly-text);
      font: inherit;
    }

    .sign-in-form input:hover:not(:disabled) {
      background: var(--jolly-control-bg-hover);
    }

    .sign-in-form input:focus-visible {
      background: var(--jolly-control-bg-focus);
      outline: none;
    }

    .sign-in-form > :not(label) {
      grid-column: 1 / -1;
    }

    .sign-in-error {
      margin: 0;
      color: var(--jolly-danger);
    }

    .sign-in-notice {
      margin: 0;
      color: var(--jolly-text-muted);
    }

    .sign-in-link {
      align-self: flex-start;
      padding: 0;
      border: none;
      background: none;
      color: var(--jolly-accent-text);
      font: inherit;
      cursor: pointer;
    }

    .sign-in-link:hover {
      text-decoration: underline;
    }

    .sign-in-link:focus-visible {
      outline: 2px solid var(--jolly-focus-ring);
      outline-offset: 1px;
    }
  `;

  @state()
  declare _mode: SignInMode;

  @state()
  declare _error: string | null;

  @state()
  declare _notice: string | null;

  @state()
  declare _pending: boolean;

  @state()
  declare _masterPasswordAsked: boolean;

  @state()
  declare _optional: boolean;

  @query("jolly-dialog")
  declare _dialog: Dialog;

  @query("input[name=username]")
  declare _username: HTMLInputElement | null;

  @query("input[name=password]")
  declare _password: HTMLInputElement | null;

  @query("input[name=master-password]")
  declare _masterPassword: HTMLInputElement | null;

  #accounts: AccountsRoutesClient<TAccount> | null = null;
  #request = new DialogRequest<SignInOutcome<TAccount>>(this, {
    dialog: () => this._dialog,
    focus: () => this._username
  });

  constructor() {
    super();
    this._mode = "login";
    this._error = null;
    this._notice = null;
    this._pending = false;
    this._masterPasswordAsked = false;
    this._optional = false;
  }

  async open(
    accounts: AccountsRoutesClient<TAccount>
  ): Promise<TAccount> {
    const outcome = await this.#show(accounts, "login", false);
    if (outcome?.status !== "active") {
      throw new Error("Another sign-in request replaced this one");
    }

    return outcome.account;
  }

  async ask(
    accounts: AccountsRoutesClient<TAccount>,
    mode: SignInMode
  ): Promise<SignInOutcome<TAccount>> {
    return await this.#show(accounts, mode, true) ?? {
      status: "dismissed"
    };
  }

  async #show(
    accounts: AccountsRoutesClient<TAccount>,
    mode: SignInMode,
    optional: boolean
  ): Promise<SignInOutcome<TAccount> | null> {
    this.#accounts = accounts;
    this._mode = mode;
    this._optional = optional;
    this._notice = accounts.invitation === undefined ? null : kInvitedNotice;
    this._error = globalThis.crypto?.subtle === undefined ?
      "Signing in needs HTTPS or localhost." :
      null;
    if (await isOutsider(accounts)) {
      this._mode = "join";
      this._notice = accounts.invitation === undefined ? kJoinNotice : kInvitedJoinNotice;
    }

    return this.#request.open();
  }

  override render(): TemplateResult {
    const register = this._mode === "register";
    const join = this._mode === "join";
    const labels = kModeLabels[this._mode];

    return html`
      <jolly-dialog
        heading=${labels.heading}
        icon="user"
        size="sm"
        .dismissible=${this._optional && !this._pending}
      >
        <form
          id="sign-in-form"
          class="sign-in-form"
          @submit=${this.#onSubmit}
          @keydown=${this.#onKeyDown}
        >
          ${join ? nothing : this.#credentialFields(register)}
          ${this._notice === null ? nothing : html`
            <p class="sign-in-notice" role="status">${this._notice}</p>
          `}
          ${this._error === null ? nothing : html`
            <p class="sign-in-error" role="alert">${this._error}</p>
          `}
        </form>
        <jolly-button
          slot="leading"
          data-action="switch"
          ?disabled=${this._pending}
          @click=${this.#switchMode}
        >${labels.switchTo}</jolly-button>
        <jolly-button
          slot="actions"
          variant="accent"
          data-action="submit"
          ?disabled=${this._pending}
          @click=${this.#submit}
        >${labels.submit}</jolly-button>
      </jolly-dialog>
    `;
  }

  #credentialFields(
    register: boolean
  ): TemplateResult {
    return html`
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
              autocomplete=${register ? "new-password" : "current-password"}
              minlength=${register ? MIN_PASSWORD_LENGTH : nothing}
              required
              ?disabled=${this._pending}
            >
          </label>
          ${register && this._masterPasswordAsked ? html`
            <label>
              <span>Master password</span>
              <input
                name="master-password"
                type="password"
                autocomplete="off"
                required
                ?disabled=${this._pending}
              >
            </label>
          ` : nothing}
          ${register && !this._masterPasswordAsked ? html`
            <button
              type="button"
              class="sign-in-link"
              ?disabled=${this._pending}
              @click=${this.#askMasterPassword}
            >I have the master password</button>
          ` : nothing}
    `;
  }

  async #switchMode(): Promise<void> {
    if (this._mode === "join") {
      await this.#accounts?.logout();
    }
    this._mode = this._mode === "login" ? "register" : "login";
    this._error = null;
    this._notice = null;
  }

  async #askMasterPassword(): Promise<void> {
    this._masterPasswordAsked = true;
    await this.updateComplete;
    this._masterPassword?.focus();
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
    const accounts = this.#accounts;
    if (accounts === null || this._pending) {
      return;
    }
    if (this._mode === "join") {
      await this.#attempt(() => this.#join(accounts));

      return;
    }
    const username = this._username;
    const password = this._password;
    const fields = [username, password, this._masterPassword];
    if (
      username === null ||
      password === null ||
      !fields.every((field) => field?.reportValidity() ?? true)
    ) {
      return;
    }

    const refusal = await this.#attempt(() => (
      this._mode === "register" ?
        this.#register(accounts, username.value, password.value) :
        this.#login(accounts, username.value, password.value)
    ));
    if (
      refusal instanceof AccountsRequestError &&
      kMasterPasswordCodes.has(refusal.code)
    ) {
      this._masterPasswordAsked = true;
      await this.updateComplete;
      this._masterPassword?.select();
    }
  }

  async #attempt(
    action: () => Promise<void>
  ): Promise<unknown> {
    this._pending = true;
    this._error = null;
    this._notice = null;
    try {
      await action();

      return null;
    }
    catch (error) {
      if (isOutsiderError(error)) {
        this._mode = "join";
        this._notice = kJoinNotice;
      }
      else if (isPending(error)) {
        this._notice = describeError(error);
      }
      else {
        this._error = describeError(error);
      }

      return error;
    }
    finally {
      this._pending = false;
    }
  }

  async #login(
    accounts: AccountsRoutesClient<TAccount>,
    username: string,
    password: string
  ): Promise<void> {
    this.#offer({
      status: "active",
      account: await accounts.login(username, password)
    });
  }

  async #join(
    accounts: AccountsRoutesClient<TAccount>
  ): Promise<void> {
    this.#offer(await accounts.join());
  }

  async #register(
    accounts: AccountsRoutesClient<TAccount>,
    username: string,
    password: string
  ): Promise<void> {
    const registration = await accounts.register(username, password, {
      masterPassword: this._masterPassword?.value
    });
    this.#offer(registration);
  }

  #offer(
    outcome: SignInOutcome<TAccount>
  ): void {
    if (outcome.status === "active" || this._optional) {
      this.#finish(outcome);

      return;
    }
    if (this._mode === "register") {
      this._mode = "login";
    }
    this._notice = kRequestSent;
  }

  #finish(
    outcome: SignInOutcome<TAccount>
  ): void {
    this.#accounts = null;
    this.#request.confirm(outcome);
  }
}

function isOutsiderError(
  error: unknown
): boolean {
  return error instanceof AccountsRequestError &&
    error.code === "membership-required";
}

async function isOutsider(
  accounts: AccountsRoutesClient<Account>
): Promise<boolean> {
  try {
    await accounts.me();

    return false;
  }
  catch (error) {
    return isOutsiderError(error);
  }
}

function isPending(
  error: unknown
): boolean {
  return error instanceof AccountsRequestError &&
    error.code === "account-pending";
}

function describeError(
  error: unknown
): string {
  if (error instanceof AccountsRequestError) {
    return kRequestMessages[error.code] ?? capitalize(error.message);
  }
  if (
    error instanceof InvalidUsernameError ||
    error instanceof InvalidPasswordError
  ) {
    return `${capitalize(error.message)}.`;
  }

  return "The studio could not be reached.";
}

function capitalize(
  message: string
): string {
  return message.charAt(0).toUpperCase() + message.slice(1);
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-sign-in": SignInDialog;
  }
}
