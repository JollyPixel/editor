// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import {
  SubscriptionController,
  foldedFieldCaptions,
  iconTone,
  type IconTone,
  type JollyChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/tab";
import "@jolly-pixel/ui/elements/tabs";
import "@jolly-pixel/ui/elements/toggle";
import type { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { STUDIO_PREFERENCES } from "../../../shared/preferences.ts";
import type { StudioSignedIn } from "../../accounts/StudioSignedIn.ts";
import {
  STUDIO_USER_CHANGE,
  type StudioUser
} from "../../accounts/StudioUser.ts";
import { BrowserState } from "../../browser/BrowserState.ts";
import { AssetKindSet } from "../../catalog/AssetKindSet.ts";
import type { ProjectDrafts } from "../../project/ProjectDrafts.ts";
import { ChangeController } from "../ChangeController.ts";
import { RosterController } from "../RosterController.ts";
import { cardStyles } from "../cardStyles.ts";
import { navMenuStyles } from "../navMenuStyles.ts";
import { navRowStyles } from "../navRowStyles.ts";
import {
  SettingsSections,
  type SettingsGroup,
  type SettingsSection
} from "./SettingsSections.ts";
import { ProjectSettingsController } from "./project/ProjectSettingsController.ts";
import "./AccessKeys.ts";
import "./AccountSettings.ts";
import "./PageReset.ts";
import "./PreferencesPage.ts";
import "./SettingsColumns.ts";
import "./SettingsSaveBar.ts";
import "./access/AccessSettings.ts";
import "./audit/AuditView.ts";
import { renderGamePage } from "./project/gamePage.ts";
import "./project/ProjectGeneral.ts";
import "./project/ProjectKindFilter.ts";
import "./project/ProjectPackages.ts";
import "./project/ProjectLinks.ts";
import "./project/ProjectKindPackage.ts";
import "./project/ProjectInvitations.ts";
import "./project/ProjectAccessRequests.ts";
import "./project/ProjectSnapshot.ts";
import "./project/ProjectAuditRetention.ts";
import "./project/OfflineGame.ts";

type ProjectSection = Exclude<
  SettingsSection,
  { kind: "account" | "preferences" | "offline-game"; }
>;

@customElement("studio-settings")
export class StudioSettings extends LitElement {
  static override styles = [cardStyles, navRowStyles, navMenuStyles, css`
    :host {
      display: flex;
      gap: var(--studio-gutter);
      width: 100%;
      height: 100%;
    }

    :host([hidden]) {
      display: none;
    }

    .menu jolly-tabs {
      flex: 0 0 auto;
    }

    .menu jolly-tabs::part(list) {
      flex: 1 1 auto;
    }

    .menu jolly-tabs::part(tab) {
      flex: 1 1 0;
    }

    nav button jolly-icon {
      flex: 0 0 auto;
      width: 16px;
      height: 16px;
    }

    nav button .pending {
      flex: 0 0 auto;
      margin-inline-start: auto;
      padding: 0 4px;
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-tab-badge-bg);
      color: var(--jolly-tab-badge-fg);
      font-size: 0.85em;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.5;
    }

    nav button .unsaved {
      flex: 0 0 auto;
      width: 8px;
      height: 8px;
      margin-inline-start: auto;
      border-radius: 50%;
      background: var(--jolly-accent-fill);
    }

    section.card {
      flex: 1 1 auto;
    }

    section.card > .card-head {
      min-height: calc(var(--studio-card-head-height) + var(--jolly-space-3));
    }

    section.card .card-title {
      align-items: center;
      font-size: 1.4em;
    }

    .card-title jolly-icon {
      flex: 0 0 auto;
      width: 20px;
      height: 20px;
    }

    .card-body {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-4);

      --studio-settings-column: 640px;
      --jolly-label-width: 45%;
      --jolly-field-label-color: var(--jolly-text);
      --jolly-field-inset-start: 0px;
    }

    .card-head jolly-toggle {
      flex: 0 0 auto;
      width: 12rem;
      color: var(--jolly-accent-text);
    }

    .card-body.folded {
      ${foldedFieldCaptions}
    }

    .card-body > * {
      max-width: var(--studio-settings-column);
    }

    .card-body.wide > * {
      max-width: calc(var(--studio-settings-column) * 2 + var(--jolly-space-4));
    }
  `];

  @property({ attribute: false })
  declare sections: SettingsSections;

  @property({ attribute: false })
  declare scopes: PreferenceScopes | null;

  @property({ attribute: false })
  declare catalog: CatalogClient | null;

  @property({ attribute: false })
  declare kinds: AssetKindSet;

  @property({ attribute: false })
  declare browserState: BrowserState;

  #user = new ChangeController<StudioUser>(this, STUDIO_USER_CHANGE);
  #project = new ProjectSettingsController(this);
  #roster = new RosterController(this);
  #preferences = new SubscriptionController<Preferences>(
    this,
    (preferences) => [
      preferences.watch(STUDIO_PREFERENCES, () => this.requestUpdate())
    ]
  );
  #visited = new Map<string, string>();

  constructor() {
    super();
    this.sections = SettingsSections.EMPTY;
    this.scopes = null;
    this.catalog = null;
    this.kinds = AssetKindSet.EMPTY;
    this.browserState = new BrowserState();
  }

  set user(
    user: StudioUser | null
  ) {
    if (user !== null) {
      this.#user.attach(user);
      this.#preferences.attach(user.preferences);
    }
    if (user?.project) {
      this.#project.attach(user.project);
    }
    if (user?.kind === "member") {
      this.#roster.attach(user.roster);
    }
  }

  get section(): string {
    return this.browserState.settingsSection;
  }

  set section(
    id: string
  ) {
    this.browserState.settingsSection = id;
    this.requestUpdate();
    this.dispatchEvent(new CustomEvent("settings-section-change", {
      bubbles: true,
      composed: true
    }));
  }

  override render(): TemplateResult {
    const current = this.sections.find(this.section) ?? this.sections.first;
    const tab = current === undefined ?
      undefined :
      this.sections.tabHolding(current.id);
    const wide = current?.wide === true;
    const project = this.#project.current;
    const drafts = project?.drafts ?? null;
    const help = this.#fieldHelp;

    return html`
      <div class="card menu">
        ${this.sections.tabs.length > 1 ? html`
          <jolly-tabs
            aria-label="Settings scopes"
            .value=${tab?.id ?? ""}
            @jolly-tab-change=${this.#onTabChange}
          >
            ${this.sections.tabs.map((entry) => html`
              <jolly-tab
                value=${entry.id}
                label=${entry.label}
                icon=${entry.icon}
                ?modified=${drafts !== null && entry.unsaved(drafts)}
              ></jolly-tab>
            `)}
          </jolly-tabs>
        ` : nothing}
        <nav aria-label="Settings sections">
          ${(tab?.groups ?? []).map(
            (group) => this.#group(group, current, drafts)
          )}
        </nav>
      </div>
      <section class="card" aria-label=${current?.label ?? "Settings"}>
        <header class="card-head">
          <h2 class="card-title">
            ${current?.icon === undefined ?
              nothing :
              html`<jolly-icon
                name=${current.icon}
                tone=${current.tone ?? ""}
              ></jolly-icon>`}
            ${current?.label ?? ""}
          </h2>
          ${current?.kind === "preferences" ? html`
            <studio-page-reset
              label=${current.label}
              .scopes=${current.scopes}
              .preferences=${this.#user.current?.preferences ?? null}
            ></studio-page-reset>
          ` : nothing}
          ${this.#preferences.current === null ? nothing : html`
            <jolly-toggle
              data-action="field-help"
              label="Show help"
              icon="info"
              colored
              .value=${help}
              @jolly-change=${this.#onFieldHelp}
            ></jolly-toggle>
          `}
        </header>
        <div
          class="card-body ${wide ? "wide" : ""} ${help ? "" : "folded"}"
          @settings-edit=${this.#onEdit}
        >
          ${current === undefined ? nothing : this.#content(current)}
        </div>
        ${project === null ? nothing : html`
          <studio-settings-save-bar .project=${project}></studio-settings-save-bar>
        `}
      </section>
    `;
  }

  get #fieldHelp(): boolean {
    const preferences = this.#preferences.current;

    return (preferences?.values(STUDIO_PREFERENCES) ?? STUDIO_PREFERENCES.defaults)
      .fieldHelp;
  }

  readonly #onFieldHelp = (
    event: CustomEvent<JollyChangeDetail<boolean>>
  ): void => {
    this.#preferences.current?.assign(
      STUDIO_PREFERENCES,
      "fieldHelp",
      event.detail.value
    );
  };

  readonly #onTabChange = (
    event: CustomEvent<{ value: string; }>
  ): void => {
    const current = this.sections.find(this.section);
    const left = current === undefined ?
      undefined :
      this.sections.tabHolding(current.id);
    if (left !== undefined && current !== undefined) {
      this.#visited.set(left.id, current.id);
    }

    const next = this.sections.tabs.find(
      (entry) => entry.id === event.detail.value
    );
    if (next !== undefined) {
      this.section = this.#visited.get(next.id) ?? next.first.id;
    }
  };

  readonly #onSectionClick = (
    event: MouseEvent
  ): void => {
    const { currentTarget } = event;
    if (currentTarget instanceof HTMLElement && currentTarget.dataset.section) {
      this.section = currentTarget.dataset.section;
    }
  };

  #group(
    group: SettingsGroup,
    current: SettingsSection | undefined,
    drafts: ProjectDrafts | null
  ): TemplateResult {
    const headingId = `settings-group-${group.id}`;

    return html`
      <section aria-labelledby=${group.label === undefined ? nothing : headingId}>
        ${group.label === undefined ?
          nothing :
          html`<h3 id=${headingId}>${group.label}</h3>`}
        <ul>
          ${group.sections.map((section) => html`
            <li>${this.#sectionButton(section, section === current, drafts)}</li>
          `)}
        </ul>
      </section>
    `;
  }

  #sectionButton(
    section: SettingsSection,
    current: boolean,
    drafts: ProjectDrafts | null
  ): TemplateResult {
    const tone = sectionTone(section);
    const roster = this.#roster.current;
    const pending = roster === null ? 0 : section.pending?.(roster) ?? 0;

    return html`
      <button
        class="nav-row"
        type="button"
        data-section=${section.id}
        aria-current=${current ? "page" : nothing}
        style=${tone === null ? nothing : `--nav-row-tone: var(--jolly-tone-${tone})`}
        @click=${this.#onSectionClick}
      >
        ${section.icon === undefined ?
          nothing :
          html`<jolly-icon name=${section.icon} tone=${tone ?? ""}></jolly-icon>`}
        <span>${section.label}</span>
        ${pending > 0 ?
          html`<span
            class="pending"
            role="img"
            aria-label="${pending} pending"
          >${pending}</span>` :
          nothing}
        ${drafts !== null && section.unsaved?.(drafts) ?
          html`<span
            class="unsaved"
            role="img"
            aria-label="Unsaved changes"
          ></span>` :
          nothing}
      </button>
    `;
  }

  #content(
    section: SettingsSection
  ): TemplateResult | typeof nothing {
    const user = this.#user.current;
    switch (section.kind) {
      case "account":
        return html`
          <studio-account-settings
            .account=${user?.account ?? null}
            .preferences=${user?.preferences ?? null}
            .scopes=${this.scopes}
          ></studio-account-settings>
        `;
      case "preferences":
        return html`
          <studio-preferences-page
            .forms=${section.forms}
            .keyBindings=${section.keyBindings}
            .shortcutScopes=${this.sections.shortcutScopes}
            .preferences=${user?.preferences ?? null}
          ></studio-preferences-page>
        `;
      case "offline-game":
        return html`
          <studio-offline-game
            .settings=${user?.kind === "offline" ? user.game : null}
            .catalog=${this.catalog}
          ></studio-offline-game>
        `;
      default:
        return user?.kind === "member" ?
          this.#projectContent(section, user) :
          nothing;
    }
  }

  readonly #onEdit = (
    event: HTMLElementEventMap["settings-edit"]
  ): void => {
    this.#project.current?.drafts.edit(event.section, event.value);
  };

  #projectContent(
    section: ProjectSection,
    user: StudioSignedIn
  ): TemplateResult | typeof nothing {
    const { project } = user;
    const { drafts } = project;
    const disabled = !project.canEdit;
    switch (section.kind) {
      case "access-keys":
        return html`
          <studio-access-keys
            .tokens=${user.agentTokens}
            .links=${user.shares}
            .catalog=${this.catalog}
            .kinds=${this.kinds}
          ></studio-access-keys>
        `;
      case "general":
        return html`
          <studio-settings-columns>
            <studio-project-general
              slot="start"
              name=${project.data?.name ?? ""}
              .access=${user.rights.allows("manageAccess") ?
                drafts.section("access").current :
                null}
            ></studio-project-general>
            <studio-project-links
              slot="start"
              .value=${drafts.section("links").current}
              ?disabled=${disabled}
            ></studio-project-links>
            <studio-project-kind-filter
              slot="end"
              .kinds=${this.kinds}
              .value=${drafts.section("kindFilter").current}
              ?disabled=${disabled}
            ></studio-project-kind-filter>
            <studio-project-packages
              slot="end"
              .user=${user}
              .settings=${project.data}
              ?unsaved=${drafts.changed}
              ?disabled=${disabled}
            ></studio-project-packages>
          </studio-settings-columns>
        `;
      case "game":
        return renderGamePage(
          {
            game: drafts.section("game").current,
            physics: drafts.section("physics").current,
            loop: drafts.section("loop").current,
            layers: drafts.section("layers").current
          },
          {
            catalog: this.catalog,
            physicsPackages: project.data?.physicsPackages ?? [],
            disabled
          }
        );
      case "storage":
        return html`
          <studio-settings-columns>
            <studio-project-snapshot
              slot="start"
              .value=${drafts.section("snapshot").current}
              ?disabled=${disabled}
            ></studio-project-snapshot>
            <studio-project-audit-retention
              slot="end"
              .value=${drafts.section("audit").current}
              ?disabled=${disabled}
            ></studio-project-audit-retention>
          </studio-settings-columns>
        `;
      case "invitations":
        return html`
          <studio-settings-columns>
            <studio-project-invitations
              slot="start"
              .roles=${drafts.section("access").saved?.roles ?? []}
              .invitations=${user.invitations}
            ></studio-project-invitations>
            <studio-project-access-requests
              slot="end"
              .defaultRole=${drafts.section("access").saved?.defaultRole ?? null}
              .roster=${user.roster}
            ></studio-project-access-requests>
          </studio-settings-columns>
        `;
      case "kind-package":
        return html`${keyed(section.id, html`
          <studio-project-kind-package
            .settings=${project.data?.kinds.find(
              (candidate) => candidate.name === section.packageName
            ) ?? null}
            .value=${drafts.section("kinds").current}
            ?disabled=${disabled}
          ></studio-project-kind-package>
        `)}`;
      case "access":
        return html`
          <studio-access-settings
            .value=${drafts.section("access").current}
            .saved=${drafts.section("access").saved}
            .roster=${user.roster}
            .kinds=${this.kinds}
          ></studio-access-settings>
        `;
      case "audit":
        return html`
          <studio-audit-view
            .user=${user}
            .catalog=${this.catalog}
          ></studio-audit-view>
        `;
      default:
        return section satisfies never;
    }
  }
}

function sectionTone(
  section: SettingsSection
): IconTone | null {
  if (section.tone !== undefined) {
    return section.tone;
  }

  return section.icon === undefined ? null : iconTone(section.icon);
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-settings": StudioSettings;
  }
}
