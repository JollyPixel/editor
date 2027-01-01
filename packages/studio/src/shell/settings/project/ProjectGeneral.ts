// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import type { JoinMode } from "@jolly-pixel/accounts";
import { PROJECT_DESCRIPTION_MAX_LENGTH } from "@jolly-pixel/server";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/text";

// Import Internal Dependencies
import type { AccessDraft } from "../../../project/AccessDraft.ts";
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";
import {
  JOIN_OPTIONS,
  optionCaption
} from "./projectFields.ts";

// CONSTANTS
const kProjectLabel = "Project";
const kNewAccountsLabel = "New accounts";

@customElement("studio-project-general")
export class ProjectGeneral extends LitElement {
  static override styles = [settingsStyles];

  @property()
  declare name: string;

  @property({ attribute: false })
  declare access: AccessDraft | null;

  constructor() {
    super();
    this.name = "";
    this.access = null;
  }

  override render(): TemplateResult {
    const { access } = this;

    return html`
      <section aria-label=${kProjectLabel}>
        <jolly-separator label=${kProjectLabel}></jolly-separator>
        <jolly-text
          label="Name"
          readonly
          .value=${this.name}
        ></jolly-text>
        ${access === null ? nothing : this.#listing(access)}
      </section>
      ${access === null ? nothing : this.#newAccounts(access)}
    `;
  }

  #listing(
    access: AccessDraft
  ): TemplateResult {
    return html`
      <jolly-text
        data-field="description"
        label="Description"
        .value=${access.description}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<string>>) => {
          this.#edit(access.withDescription(
            event.detail.value.trim().slice(0, PROJECT_DESCRIPTION_MAX_LENGTH)
          ));
        }}
      ></jolly-text>
      <jolly-checkbox
        data-field="listed"
        label="Listed"
        description="Show the project to everyone on the server's projects page, so newcomers can join it"
        description-display="caption"
        .value=${access.listed}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<boolean>>) => {
          this.#edit(access.withListing(event.detail.value));
        }}
      ></jolly-checkbox>
      <jolly-checkbox
        data-field="guests"
        label="Guests"
        description="Let anyone with the address watch the project and play its game without an account"
        description-display="caption"
        .value=${access.guests}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<boolean>>) => {
          this.#edit(access.withGuests(event.detail.value));
        }}
      ></jolly-checkbox>
    `;
  }

  #newAccounts(
    access: AccessDraft
  ): TemplateResult {
    return html`
      <section aria-label=${kNewAccountsLabel}>
        <jolly-separator label=${kNewAccountsLabel}></jolly-separator>
        <jolly-select
          data-field="default-role"
          label="Default role"
          .options=${access.roles.map((role) => {
            return {
              value: role,
              label: role
            };
          })}
          .value=${access.defaultRole}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<string>>) => {
            this.#edit(access.withDefaultRole(event.detail.value));
          }}
        ></jolly-select>
        <jolly-select
          data-field="join"
          label="Joining"
          description=${optionCaption(JOIN_OPTIONS, access.join)}
          description-display="caption"
          .options=${JOIN_OPTIONS}
          .value=${access.join}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<JoinMode>>) => {
            this.#edit(access.withJoin(event.detail.value));
          }}
        ></jolly-select>
      </section>
    `;
  }

  #edit(
    access: AccessDraft
  ): void {
    this.dispatchEvent(new SettingsEditEvent("access", access));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-general": ProjectGeneral;
  }
}
