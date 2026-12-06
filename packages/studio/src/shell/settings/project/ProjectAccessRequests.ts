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
  state
} from "lit/decorators.js";
import type {
  AccessRequest,
  AccountsRoster
} from "@jolly-pixel/accounts";
import "@jolly-pixel/ui/elements/button";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/message";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/separator";

// Import Internal Dependencies
import { roleLabel } from "../../../accounts/roleLabel.ts";
import { listRowStyles } from "../../listRowStyles.ts";
import { RosterController } from "../../RosterController.ts";
import { StudioErrorEvent } from "../../StudioErrorEvent.ts";
import { settingsStyles } from "../settingsStyles.ts";

// CONSTANTS
const kRequestsLabel = "Access requests";
const kRequestsDescription = "Accounts that asked to join while the " +
  "project asks an admin first. Approving or denying one acts at once.";

@customElement("studio-project-access-requests")
export class ProjectAccessRequests extends LitElement {
  static override styles = [settingsStyles, listRowStyles, css`
    ul.rows > li jolly-select {
      flex: 0 0 160px;

      --jolly-label-width: auto;
    }
  `];

  #roster = new RosterController(this);

  @property({ attribute: false })
  declare defaultRole: string | null;

  @state()
  declare _approveAs: ReadonlyMap<string, string>;

  constructor() {
    super();
    this.defaultRole = null;
    this._approveAs = new Map();
  }

  set roster(
    roster: AccountsRoster
  ) {
    this.#roster.attach(roster);
  }

  override render(): TemplateResult {
    const roster = this.#roster.current;
    const requests = roster?.requests ?? [];

    return html`
      <section aria-label=${kRequestsLabel}>
        <jolly-separator
          label=${kRequestsLabel}
          description=${kRequestsDescription}
        ></jolly-separator>
        ${roster === null || requests.length === 0 ? html`
          <jolly-message flush>No pending request.</jolly-message>
        ` : this.#requests(roster, requests)}
      </section>
    `;
  }

  #requests(
    roster: AccountsRoster,
    requests: readonly AccessRequest[]
  ): TemplateResult {
    const roles = roster.roles.map((role) => {
      return {
        value: role,
        label: roleLabel(role)
      };
    });

    return html`
      <ul class="rows" aria-label="Pending access requests">
        ${requests.map((request) => {
          const role = this.#approveRole(request, roster);

          return html`
            <li data-request=${request.username}>
              <span class="row-text">
                <span class="row-title">${request.username}</span>
              </span>
              <jolly-select
                label="Approve as"
                .options=${roles}
                .value=${role}
                @jolly-change=${(event: CustomEvent<{ value: string; }>) => {
                  this._approveAs = new Map(this._approveAs)
                    .set(request.username, event.detail.value);
                }}
              ></jolly-select>
              <jolly-button
                data-action="approve"
                variant="accent"
                @click=${() => this.#run(roster.approve(request.username, role))}
              >Approve</jolly-button>
              <jolly-button
                data-action="deny"
                variant="danger"
                @click=${() => void this.#deny(roster, request)}
              >Deny</jolly-button>
            </li>
          `;
        })}
      </ul>
    `;
  }

  #approveRole(
    request: AccessRequest,
    roster: AccountsRoster
  ): string {
    const chosen = this._approveAs.get(request.username);
    if (chosen !== undefined && roster.roles.includes(chosen)) {
      return chosen;
    }
    const { defaultRole } = this;

    return defaultRole !== null && roster.roles.includes(defaultRole) ?
      defaultRole :
      roster.roles[0];
  }

  async #deny(
    roster: AccountsRoster,
    request: AccessRequest
  ): Promise<void> {
    const confirmed = await showConfirm({
      title: `Deny "${request.username}"?`,
      message: "The request will be deleted and the username freed.",
      confirmLabel: "Deny",
      danger: true
    });
    if (confirmed) {
      this.#run(roster.deny(request.username));
    }
  }

  #run(
    change: Promise<void>
  ): void {
    change.catch((error: unknown) => {
      this.dispatchEvent(StudioErrorEvent.from(error));
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-access-requests": ProjectAccessRequests;
  }
}
