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
  property,
  state
} from "lit/decorators.js";
import type { Invitation } from "@jolly-pixel/accounts";
import "@jolly-pixel/ui/elements/button";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/message";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/text";
import "@jolly-pixel/ui/elements/toolbar";

// Import Internal Dependencies
import { roleLabel } from "../../../accounts/roleLabel.ts";
import type {
  CreatedInvitationLink,
  StudioInvitations
} from "../../../invitations/StudioInvitations.ts";
import { listRowStyles } from "../../listRowStyles.ts";
import { RemoteStateController } from "../../RemoteStateController.ts";
import { settingsStyles } from "../settingsStyles.ts";

// CONSTANTS
const kInvitationsDescription = "A link that lets one person join the " +
  "project with a role, even when it takes new members by invitation only. " +
  "It works once, for 7 days.";
const kDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium"
});

@customElement("studio-project-invitations")
export class ProjectInvitations extends LitElement {
  static override styles = [settingsStyles, listRowStyles, css`
    .revealed {
      display: grid;
      gap: var(--jolly-space-2);
      padding: var(--jolly-space-2);
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-surface-sunken);
    }

    .revealed p {
      margin: 0;
    }

    code {
      overflow-wrap: anywhere;
      user-select: all;
    }
  `];

  #invitations = new RemoteStateController<StudioInvitations>(this);

  @property({ attribute: false })
  declare roles: readonly string[];

  @state()
  declare _role: string | null;

  @state()
  declare _email: string;

  @state()
  declare _revealed: CreatedInvitationLink | null;

  @state()
  declare _copied: boolean;

  constructor() {
    super();
    this.roles = [];
    this._role = null;
    this._email = "";
    this._revealed = null;
    this._copied = false;
  }

  set invitations(
    invitations: StudioInvitations
  ) {
    this.#invitations.attach(invitations);
    void invitations.load();
  }

  override render(): TemplateResult {
    const invitations = this.#invitations.current?.invitations ?? [];

    return html`
      <section aria-label="Invitation links">
        <jolly-separator
          label="Invitation links"
          description=${kInvitationsDescription}
        ></jolly-separator>
        <jolly-select
          data-field="invitation-role"
          label="Role"
          .options=${this.roles.map((role) => {
            return {
              value: role,
              label: roleLabel(role)
            };
          })}
          .value=${this.#role()}
          @jolly-change=${(event: CustomEvent<{ value: string; }>) => {
            this._role = event.detail.value;
          }}
        ></jolly-select>
        <jolly-text
          data-field="invitation-email"
          label="Email"
          description="Optional: only a GitHub or Google account with this verified address can use it"
          description-display="caption"
          placeholder="Anyone with the link"
          .value=${this._email}
          @jolly-input=${(event: CustomEvent<{ value: string; }>) => {
            this._email = event.detail.value;
          }}
        ></jolly-text>
        <jolly-button
          variant="accent"
          data-action="create-invitation"
          ?disabled=${this.#role() === ""}
          @click=${this.#create}
        >Create link</jolly-button>
        ${this.#renderRevealed()}
        ${this.#invitations.error()}
        ${invitations.length === 0 ? html`
          <jolly-message flush>No pending invitation.</jolly-message>
        ` : html`
          <ul class="rows" aria-label="Pending invitations">
            ${invitations.map((invitation) => this.#renderInvitation(invitation))}
          </ul>
        `}
      </section>
    `;
  }

  #role(): string {
    const chosen = this._role;

    return chosen !== null && this.roles.includes(chosen) ?
      chosen :
      this.roles[0] ?? "";
  }

  #renderRevealed(): TemplateResult | typeof nothing {
    const revealed = this._revealed;
    if (revealed === null) {
      return nothing;
    }

    return html`
      <div class="revealed" data-invitation=${revealed.invitation.id}>
        <p>Send this link to the person you invite. It is shown only now.</p>
        <code>${revealed.url}</code>
        <jolly-toolbar label="Invitation link actions">
          <jolly-button
            variant="accent"
            data-action="copy-invitation"
            @click=${this.#copy}
          >${this._copied ? "Copied" : "Copy the link"}</jolly-button>
          <jolly-button
            data-action="dismiss"
            @click=${this.#dismiss}
          >Done</jolly-button>
        </jolly-toolbar>
      </div>
    `;
  }

  #renderInvitation(
    invitation: Invitation
  ): TemplateResult {
    return html`
      <li data-invitation=${invitation.id}>
        <div class="row-text">
          <span class="row-title">${roleLabel(invitation.role)}</span>
          <span class="row-meta">
            ${invitation.email ?? "Anyone with the link"},
            until ${kDate.format(invitation.expiresAt)}.
          </span>
        </div>
        <jolly-button
          variant="danger"
          data-action="revoke-invitation"
          @click=${() => this.#revoke(invitation)}
        >Revoke</jolly-button>
      </li>
    `;
  }

  readonly #create = async(): Promise<void> => {
    const invitations = this.#invitations.current;
    if (invitations === null) {
      return;
    }

    const email = this._email.trim();
    const created = await invitations.create({
      role: this.#role(),
      email: email === "" ? null : email
    });
    if (created === null) {
      return;
    }
    this._email = "";
    this._copied = false;
    this._revealed = created;
  };

  readonly #copy = async(): Promise<void> => {
    if (this._revealed === null) {
      return;
    }

    try {
      await navigator.clipboard.writeText(this._revealed.url);
      this._copied = true;
    }
    catch {
      this._copied = false;
    }
  };

  readonly #dismiss = (): void => {
    this._revealed = null;
  };

  async #revoke(
    invitation: Invitation
  ): Promise<void> {
    const confirmed = await showConfirm({
      title: "Revoke this invitation?",
      message: "The link stops working for good.",
      confirmLabel: "Revoke",
      danger: true
    });
    if (!confirmed) {
      return;
    }

    await this.#invitations.current?.revoke(invitation.id);
    if (this._revealed?.invitation.id === invitation.id) {
      this._revealed = null;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-invitations": ProjectInvitations;
  }
}
