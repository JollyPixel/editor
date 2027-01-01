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
  ConfirmationDeclinedError,
  type Account,
  type AccountsRoutesClient,
  type JoinMode
} from "@jolly-pixel/accounts";
import type {
  ArchivedProjectSummary,
  ProjectRemoval,
  ProjectSummary,
  ProjectsReply
} from "@jolly-pixel/server";
import type { ContextMenuEntry } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { roleLabel } from "../../accounts/roleLabel.ts";
import { PasswordDialog } from "../../shell/account/PasswordDialog.ts";
import "../../shell/account/SignInDialog.ts";
import type {
  SignInDialog,
  SignInMode
} from "../../shell/account/SignInDialog.ts";
import { projectOpens } from "../projectOpens.ts";
import { ProjectsClient } from "../ProjectsClient.ts";
import {
  projectTile,
  projectTileStyles
} from "../projectTile.ts";
import "./ArchivedProjectList.ts";
import "./ImportProjectDialog.ts";
import { ProjectActions } from "./ProjectActions.ts";
import "./ProjectNameDialog.ts";
import { projectRowStyles } from "./projectRow.styles.ts";
import { projectsPageStyles } from "./ProjectsPage.styles.ts";

// CONSTANTS
const kRenameEntry: ContextMenuEntry = {
  id: "rename",
  label: "Rename…",
  icon: "pencil"
};
const kProjectMenus: Record<ProjectRemoval, readonly ContextMenuEntry[]> = {
  archive: [
    kRenameEntry,
    {
      id: "archive",
      label: "Archive…",
      icon: "archive"
    },
    "separator",
    {
      id: "delete",
      label: "Delete…",
      icon: "trash",
      intent: "danger"
    }
  ],
  unlist: [
    kRenameEntry,
    "separator",
    {
      id: "unlist",
      label: "Remove from list…",
      icon: "trash",
      intent: "danger"
    }
  ]
};
const kJoinLabels: Record<JoinMode, JoinLabels> = {
  open: {
    detail: "Open to everyone",
    action: "Join"
  },
  request: {
    detail: "Joins once an admin approves",
    action: "Request access"
  },
  invite: {
    detail: "Invitation only",
    action: null
  }
};

interface JoinLabels {
  detail: string;
  action: string | null;
}

@customElement("studio-projects")
export class ProjectsPage extends LitElement {
  static override styles = [
    projectTileStyles,
    projectRowStyles,
    projectsPageStyles
  ];

  @state()
  declare _reply: ProjectsReply | undefined;

  @state()
  declare _error: string | null;

  @query("studio-sign-in")
  declare _signIn: SignInDialog<Account>;

  @query("studio-project-name")
  declare _projectName: HTMLElementTagNameMap["studio-project-name"];

  @query("studio-import-project")
  declare _importProject: HTMLElementTagNameMap["studio-import-project"];

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"];

  #client = ProjectsClient.at(new URL("../", document.baseURI), {
    confirm: PasswordDialog.ask
  });
  #actions = new ProjectActions(this.#client, {
    taken: () => this.#taken(),
    askName: (request) => this._projectName.open(request),
    attempt: (action) => this.#attempt(action),
    reload: () => this.#reload()
  });
  #menuSlug = "";

  constructor() {
    super();
    this._reply = undefined;
    this._error = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  override render(): TemplateResult {
    return html`
      <main>${this.#page()}</main>
      <studio-sign-in></studio-sign-in>
      <studio-project-name></studio-project-name>
      <studio-import-project></studio-import-project>
      <jolly-context-menu
        label="Project actions"
        align="end"
        .items=${kProjectMenus[this._reply?.removal ?? "archive"]}
        @jolly-context-action=${this.#onMenuAction}
      ></jolly-context-menu>
    `;
  }

  #page(): TemplateResult | typeof nothing {
    const reply = this._reply;
    if (reply === undefined) {
      return this.#alert();
    }
    if (!reply.claimed) {
      return html`
        ${visitorHeader("Create the owner account to set up this server")}
        ${this.#alert()}
        <div class="board">
          ${emptyState(
            "settings",
            "This server has no owner yet",
            "Its owner creates, imports and deletes its projects.",
            html`
              <jolly-button
                variant="accent"
                @click=${() => void this.#signIn("register")}
              >Create the owner account</jolly-button>
            `
          )}
        </div>
      `;
    }
    const { account, projects, archives } = reply;

    return html`
      ${this.#header(account)}
      ${this.#alert()}
      <div class="board">
        ${this.#board(account, projects)}
        ${this.#archived(archives)}
      </div>
    `;
  }

  #archived(
    archives: readonly ArchivedProjectSummary[]
  ): TemplateResult | typeof nothing {
    return archives.length === 0 ? nothing : html`
      <studio-archived-projects
        .archives=${archives}
        .actions=${this.#actions}
      ></studio-archived-projects>
    `;
  }

  #alert(): TemplateResult | typeof nothing {
    return this._error === null ? nothing : html`
      <p class="alert" role="alert">
        <span>${this._error}</span>
        <button class="link" @click=${() => {
          this._error = null;
        }}>Dismiss</button>
      </p>
    `;
  }

  #header(
    account: Account | null
  ): TemplateResult {
    if (account === null) {
      return visitorHeader(
        "Sign in, or join a project to create your account",
        html`
          <jolly-button
            variant="accent"
            @click=${() => void this.#signIn("login")}
          >Sign in</jolly-button>
        `
      );
    }

    return html`
      <header>
        <jolly-avatar
          peer-id=${account.id}
          image=${account.avatar ?? ""}
        ></jolly-avatar>
        <div class="who">
          <span class="username">${account.username}</span>
          <span class="standing">
            ${account.owner ? "Server owner" : "Signed in"}
          </span>
        </div>
        <jolly-button @click=${this.#signOut}>Sign out</jolly-button>
      </header>
    `;
  }

  #board(
    account: Account | null,
    projects: readonly ProjectSummary[]
  ): TemplateResult {
    const owner = account?.owner === true;
    if (projects.length === 0) {
      return owner ?
        emptyState(
          "folder",
          "No project yet",
          "Create a project, or import one exported from another studio.",
          this.#ownerActions()
        ) :
        emptyState(
          "lock",
          "No project is open to newcomers",
          "Ask a project admin for the link to their project."
        );
    }
    const joined = projects.filter((project) => project.membership !== null);
    const discovered = projects.filter(
      (project) => project.membership === null
    );

    return html`
      <div class="projects">
        ${owner || joined.length > 0 ? group(
          "Your projects",
          joined.map((project) => this.#project(project, owner)),
          owner ? this.#ownerActions() : nothing
        ) : nothing}
        ${discovered.length > 0 ? group(
          "Open to newcomers",
          discovered.map((project) => this.#project(project, false))
        ) : nothing}
      </div>
    `;
  }

  #ownerActions(): TemplateResult {
    return html`
      <jolly-button
        icon="import"
        @click=${this.#openImport}
      >Import…</jolly-button>
      <jolly-button
        icon="plus"
        variant="accent"
        @click=${this.#openNewProject}
      >New project</jolly-button>
    `;
  }

  #project(
    project: ProjectSummary,
    owner: boolean
  ): TemplateResult {
    const closed = project.membership !== null && !projectOpens(project);
    const description = project.access?.description ?? "";

    return html`
      <section
        aria-label=${project.slug}
        data-project=${project.slug}
        ?data-closed=${closed}
      >
        ${projectTile(project.slug)}
        <span class="name">
          <span class="slug">${project.slug}</span>
          ${description === "" ? nothing : html`<span class="description">${description}</span>`}
          ${projectDetail(project)}
        </span>
        ${owner ? html`
          <jolly-button
            class="more"
            icon="more"
            icon-only
            label="More actions for ${project.slug}"
            aria-haspopup="menu"
            @click=${(event: MouseEvent) => this.#openMenu(event, project.slug)}
          ></jolly-button>
        ` : nothing}
        ${this.#projectAction(project)}
      </section>
    `;
  }

  #projectAction(
    project: ProjectSummary
  ): TemplateResult | typeof nothing {
    if (project.membership !== null) {
      return projectOpens(project) ? html`
        <jolly-button
          variant="accent"
          @click=${() => location.assign(this.#client.projectPage(project.slug))}
        >Open</jolly-button>
      ` : nothing;
    }
    const action = project.access === null ?
      null :
      kJoinLabels[project.access.join].action;

    return html`
      ${project.access?.guests ? html`
        <jolly-button
          data-action="guest"
          @click=${() => location.assign(this.#client.projectPage(project.slug))}
        >Open as guest</jolly-button>
      ` : nothing}
      ${action === null ? nothing : html`
        <jolly-button
          variant="accent"
          @click=${() => void this.#join(project)}
        >${action}</jolly-button>
      `}
    `;
  }

  #taken(): string[] {
    return this._reply?.projects.map((project) => project.slug) ?? [];
  }

  readonly #openNewProject = (): void => {
    void this._projectName.open({
      heading: "New project",
      icon: "plus",
      confirmLabel: "Create",
      pendingLabel: "Creating…",
      slug: "",
      taken: this.#taken(),
      submit: async(slug) => {
        await this.#client.create(slug);
        location.assign(this.#client.projectPage(slug));
      }
    });
  };

  readonly #openImport = (): void => {
    void this._importProject.open({
      taken: this.#taken(),
      import: async(slug, archive) => {
        await this.#client.import(slug, archive);
        location.assign(this.#client.projectPage(slug));
      }
    });
  };

  #openMenu(
    event: MouseEvent,
    slug: string
  ): void {
    if (event.currentTarget instanceof HTMLElement) {
      this.#menuSlug = slug;
      this._menu.openBelow(event.currentTarget);
    }
  }

  readonly #onMenuAction = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    switch (event.detail.id) {
      case "rename":
        void this.#actions.rename(this.#menuSlug);
        break;
      case "archive":
        void this.#actions.archive(this.#menuSlug);
        break;
      case "delete":
        void this.#actions.remove(this.#menuSlug);
        break;
      case "unlist":
        void this.#actions.unlist(this.#menuSlug);
        break;
    }
  };

  async #reload(): Promise<void> {
    this._reply = await this.#client.list();
  }

  async #refresh(): Promise<void> {
    await this.#attempt(() => this.#reload());
  }

  async #signIn(
    mode: SignInMode
  ): Promise<void> {
    const outcome = await this._signIn.ask(this.#client.accounts, mode);
    if (outcome.status !== "dismissed") {
      await this.#refresh();
    }
  }

  async #join(
    project: ProjectSummary
  ): Promise<void> {
    await this.#attempt(async() => {
      const accounts: AccountsRoutesClient<Account> =
        this.#client.projectAccounts(project.slug);
      const outcome = this._reply?.account === null ?
        await this._signIn.ask(accounts, "register") :
        await accounts.join();
      if (outcome.status === "active") {
        location.assign(this.#client.projectPage(project.slug));

        return;
      }
      await this.#reload();
    });
  }

  readonly #signOut = async(): Promise<void> => {
    await this.#attempt(async() => {
      await this.#client.accounts.logout();
      await this.#reload();
    });
  };

  async #attempt(
    action: () => Promise<void>
  ): Promise<void> {
    this._error = null;
    try {
      await action();
    }
    catch (error) {
      if (!(error instanceof ConfirmationDeclinedError)) {
        this._error = errorMessage(error);
      }
    }
  }
}

function projectDetail(
  project: ProjectSummary
): TemplateResult | typeof nothing {
  const { unavailable, membership, access } = project;
  if (unavailable !== null) {
    return html`<span class="unavailable">${unavailable}</span>`;
  }
  if (membership === null) {
    return access === null ? nothing : detail(kJoinLabels[access.join].detail);
  }

  return membership.status === "pending" ?
    detail("Awaiting an admin's approval") :
    detail(roleLabel(membership.role));
}

function detail(
  text: string
): TemplateResult {
  return html`<span class="detail">${text}</span>`;
}

function visitorHeader(
  standing: string,
  action: TemplateResult | typeof nothing = nothing
): TemplateResult {
  return html`
    <header>
      <div class="who">
        <span class="username">Projects</span>
        <span class="standing">${standing}</span>
      </div>
      ${action}
    </header>
  `;
}

function group(
  heading: string,
  rows: readonly TemplateResult[],
  actions: TemplateResult | typeof nothing = nothing
): TemplateResult {
  return html`
    <div class="group" role="group" aria-label=${heading}>
      <div class="toolbar">
        <h2 class="count">${heading}</h2>
        ${actions}
      </div>
      ${rows}
    </div>
  `;
}

function emptyState(
  icon: string,
  title: string,
  text: string,
  actions: TemplateResult | typeof nothing = nothing
): TemplateResult {
  return html`
    <div class="empty">
      <div class="ring"><jolly-icon name=${icon}></jolly-icon></div>
      <p class="title">${title}</p>
      <p>${text}</p>
      ${actions === nothing ? nothing : html`
        <div class="actions">${actions}</div>
      `}
    </div>
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-projects": ProjectsPage;
  }
}
