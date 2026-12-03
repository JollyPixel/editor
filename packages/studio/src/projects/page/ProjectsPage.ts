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
import type {
  Account,
  JoinMode
} from "@jolly-pixel/accounts";
import type {
  ProjectSummary,
  ProjectsReply
} from "@jolly-pixel/server";
import type {
  ContextMenuEntry,
  Dialog
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/icon";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { roleLabel } from "../../accounts/roleLabel.ts";
import "../../shell/account/SignInDialog.ts";
import {
  projectOpens,
  projectPage
} from "../projectPage.ts";
import { ProjectsClient } from "../ProjectsClient.ts";
import {
  projectTile,
  projectTileStyles
} from "../projectTile.ts";
import "./ImportProjectDialog.ts";
import "./ProjectNameDialog.ts";
import { projectsPageStyles } from "./ProjectsPage.styles.ts";

// CONSTANTS
const kProjectMenu: readonly ContextMenuEntry[] = [
  {
    id: "rename",
    label: "Rename…",
    icon: "pencil"
  },
  "separator",
  {
    id: "delete",
    label: "Delete…",
    icon: "trash",
    intent: "danger"
  }
];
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
    projectsPageStyles
  ];

  @state()
  declare _reply: ProjectsReply | undefined;

  @state()
  declare _error: string | null;

  @state()
  declare _signInError: string | null;

  @query("jolly-dialog.server-sign-in")
  declare _signIn: Dialog;

  @query("studio-sign-in")
  declare _projectSignIn: HTMLElementTagNameMap["studio-sign-in"];

  @query("studio-project-name")
  declare _projectName: HTMLElementTagNameMap["studio-project-name"];

  @query("studio-import-project")
  declare _importProject: HTMLElementTagNameMap["studio-import-project"];

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"];

  #client = ProjectsClient.at(new URL("../", document.baseURI));
  #menuSlug = "";

  constructor() {
    super();
    this._reply = undefined;
    this._error = null;
    this._signInError = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  override render(): TemplateResult {
    const reply = this._reply;

    return html`
      <main>
        ${reply === undefined ? nothing : this.#header(reply.account)}
        ${this.#alert()}
        ${this.#content()}
      </main>
      ${this.#signInDialog()}
      <studio-sign-in></studio-sign-in>
      <studio-project-name></studio-project-name>
      <studio-import-project></studio-import-project>
      <jolly-context-menu
        label="Project actions"
        align="end"
        .items=${kProjectMenu}
        @jolly-context-action=${this.#onMenuAction}
      ></jolly-context-menu>
    `;
  }

  #content(): TemplateResult | typeof nothing {
    if (this._reply === undefined) {
      return nothing;
    }
    const { account, projects } = this._reply;

    return html`<div class="board">${this.#board(account, projects)}</div>`;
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
      return html`
        <header>
          <div class="who">
            <span class="username">Projects</span>
            <span class="standing">
              Sign in, or join a project to create your account
            </span>
          </div>
          <jolly-button
            variant="accent"
            @click=${this.#openSignIn}
          >Sign in</jolly-button>
        </header>
      `;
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

    return html`
      <section
        aria-label=${project.slug}
        data-project=${project.slug}
        ?data-closed=${closed}
      >
        ${projectTile(project.slug)}
        <span class="name">
          <span class="slug">${project.slug}</span>
          ${projectDescription(project)}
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
          @click=${() => location.assign(projectUrl(project.slug))}
        >Open</jolly-button>
      ` : nothing;
    }
    const action = project.access === null ?
      null :
      kJoinLabels[project.access.join].action;

    return action === null ? nothing : html`
      <jolly-button
        variant="accent"
        @click=${() => void this.#join(project)}
      >${action}</jolly-button>
    `;
  }

  #signInDialog(): TemplateResult {
    return html`
      <jolly-dialog class="server-sign-in" heading="Sign in">
        <form
          class="sign-in"
          aria-label="Sign in"
          @submit=${this.#onSignIn}
        >
          <label>
            <span>Username</span>
            <input name="username" autocomplete="username" required>
          </label>
          <label>
            <span>Password</span>
            <input
              name="password"
              type="password"
              autocomplete="current-password"
              required
            >
          </label>
          ${this._signInError === null ? nothing : html`
            <p class="sign-in-error" role="alert">${this._signInError}</p>
          `}
          <jolly-button variant="accent" type="submit">Sign in</jolly-button>
        </form>
      </jolly-dialog>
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
        location.assign(projectUrl(slug));
      }
    });
  };

  readonly #openImport = (): void => {
    void this._importProject.open({
      taken: this.#taken(),
      import: async(slug, archive) => {
        await this.#client.import(slug, archive);
        location.assign(projectUrl(slug));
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
        this.#rename(this.#menuSlug);
        break;
      case "delete":
        void this.#remove(this.#menuSlug);
        break;
    }
  };

  #rename(
    slug: string
  ): void {
    void this._projectName.open({
      heading: `Rename "${slug}"`,
      icon: "pencil",
      confirmLabel: "Rename",
      pendingLabel: "Renaming…",
      slug,
      taken: this.#taken().filter((other) => other !== slug),
      submit: async(to) => {
        await this.#client.rename(slug, to);
        void this.#refresh();
      }
    });
  }

  async #remove(
    slug: string
  ): Promise<void> {
    const confirmed = await showConfirm({
      title: `Delete the project "${slug}"?`,
      message: "Its folder moves to the trash of the server's state folder, " +
        "from where it can be moved back by hand.",
      confirmLabel: "Delete",
      danger: true
    });
    if (!confirmed) {
      return;
    }
    await this.#attempt(async() => {
      await this.#client.remove(slug);
      this._reply = await this.#client.list();
    });
  }

  async #refresh(): Promise<void> {
    await this.#attempt(async() => {
      this._reply = await this.#client.list();
    });
  }

  readonly #openSignIn = async(): Promise<void> => {
    this._signInError = null;
    await this._signIn.showModal();
    this._signIn.querySelector("input")?.focus();
  };

  readonly #onSignIn = async(
    event: SubmitEvent
  ): Promise<void> => {
    event.preventDefault();
    const form = event.target instanceof HTMLFormElement ?
      new FormData(event.target) :
      new FormData();
    this._signInError = null;
    try {
      await this.#client.signIn(
        String(form.get("username") ?? ""),
        String(form.get("password") ?? "")
      );
    }
    catch (error) {
      this._signInError = errorMessage(error);

      return;
    }
    this._signIn.close();
    await this.#refresh();
  };

  async #join(
    project: ProjectSummary
  ): Promise<void> {
    await this.#attempt(async() => {
      const accounts = this.#client.projectAccounts(project.slug);
      const outcome = this._reply?.account === null ?
        await this._projectSignIn.ask(accounts) :
        await accounts.join();
      if (outcome.status === "active") {
        location.assign(projectUrl(project.slug));

        return;
      }
      this._reply = await this.#client.list();
    });
  }

  readonly #signOut = async(): Promise<void> => {
    await this.#attempt(async() => {
      await this.#client.signOut();
      this._reply = await this.#client.list();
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
      this._error = errorMessage(error);
    }
  }
}

function projectDescription(
  project: ProjectSummary
): TemplateResult | typeof nothing {
  const description = project.access?.description ?? "";

  return description === "" ?
    nothing :
    html`<span class="description">${description}</span>`;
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

function projectUrl(
  slug: string
): string {
  return projectPage(document.baseURI, slug).href;
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-projects": ProjectsPage;
  }
}
