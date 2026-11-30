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
import type { Account } from "@jolly-pixel/accounts";
import {
  PROJECT_PAGES_PREFIX,
  type ProjectSummary,
  type ProjectsReply
} from "@jolly-pixel/server";
import type { ContextMenuEntry } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/icon";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { roleLabel } from "../../accounts/roleLabel.ts";
import { ProjectsClient } from "../ProjectsClient.ts";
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

@customElement("studio-projects")
export class ProjectsPage extends LitElement {
  static override styles = projectsPageStyles;

  @state()
  declare _reply: ProjectsReply | null | undefined;

  @state()
  declare _error: string | null;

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
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#refresh();
  }

  override render(): TemplateResult {
    const reply = this._reply;

    return html`
      <main>
        ${reply === null || reply === undefined ?
          nothing :
          this.#header(reply.account)}
        ${this.#alert()}
        ${this.#content()}
      </main>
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
    if (this._reply === null) {
      return html`<div class="board">${this.#signInForm()}</div>`;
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
    account: Account
  ): TemplateResult {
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
    account: Account,
    projects: readonly ProjectSummary[]
  ): TemplateResult {
    if (projects.length === 0) {
      return account.owner ?
        emptyState(
          "folder",
          "No project yet",
          "Create a project, or import one exported from another studio.",
          this.#ownerActions()
        ) :
        emptyState(
          "lock",
          "You belong to no project yet",
          "Open an invite link from a project admin to join one."
        );
    }

    const count = projects.length;

    return html`
      <div class="toolbar">
        <span class="count">
          ${count} ${count === 1 ? "project" : "projects"}
        </span>
        ${account.owner ? this.#ownerActions() : nothing}
      </div>
      <div class="projects">
        ${projects.map((project) => this.#project(project, account.owner))}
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
    const closed = project.pending || project.unavailable !== null;

    return html`
      <section
        aria-label=${project.slug}
        data-project=${project.slug}
        ?data-closed=${closed}
      >
        <span
          class="tile"
          style="--hue: ${tileHue(project.slug)}"
          aria-hidden="true"
        >${project.slug.charAt(0).toUpperCase()}</span>
        <span class="name">
          <span class="slug">${project.slug}</span>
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
        ${closed ? nothing : html`
          <jolly-button
            variant="accent"
            @click=${() => location.assign(projectUrl(project))}
          >Open</jolly-button>
        `}
      </section>
    `;
  }

  #signInForm(): TemplateResult {
    return html`
      <div class="empty">
        <form
          class="sign-in"
          aria-label="Sign in"
          @submit=${this.#onSignIn}
        >
          <span class="title">Sign in to this server</span>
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
          <jolly-button variant="accent" type="submit">Sign in</jolly-button>
        </form>
      </div>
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
        const project = await this.#client.create(slug);
        location.assign(projectUrl(project));
      }
    });
  };

  readonly #openImport = (): void => {
    void this._importProject.open({
      taken: this.#taken(),
      import: async(slug, archive) => {
        const project = await this.#client.import(slug, archive);
        location.assign(projectUrl(project));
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

  readonly #onSignIn = async(
    event: SubmitEvent
  ): Promise<void> => {
    event.preventDefault();
    const form = event.target instanceof HTMLFormElement ?
      new FormData(event.target) :
      new FormData();
    await this.#attempt(async() => {
      await this.#client.signIn(
        String(form.get("username") ?? ""),
        String(form.get("password") ?? "")
      );
      this._reply = await this.#client.list();
    });
  };

  readonly #signOut = async(): Promise<void> => {
    await this.#attempt(async() => {
      await this.#client.signOut();
      this._reply = null;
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

function projectDetail(
  project: ProjectSummary
): TemplateResult | typeof nothing {
  if (project.unavailable !== null) {
    return html`<span class="unavailable">${project.unavailable}</span>`;
  }
  if (project.pending) {
    return html`<span class="detail">Awaiting an admin's approval</span>`;
  }

  return project.role === null ?
    nothing :
    html`<span class="detail">${roleLabel(project.role)}</span>`;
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

function tileHue(
  slug: string
): number {
  let hash = 0;
  for (const char of slug) {
    hash = ((hash * 31) + char.charCodeAt(0)) % 360;
  }

  return hash;
}

function projectUrl(
  project: ProjectSummary
): string {
  return new URL(
    `..${PROJECT_PAGES_PREFIX}${encodeURIComponent(project.slug)}/`,
    document.baseURI
  ).href;
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-projects": ProjectsPage;
  }
}
