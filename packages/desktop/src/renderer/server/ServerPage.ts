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
  ButtonVariant,
  JollyTabChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/spinner";
import "@jolly-pixel/ui/elements/tabs";
import "@jolly-pixel/ui/elements/tab";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  LOG_LINES_KEPT,
  type ListedProject,
  type LocalServerStatus,
  type LogLine
} from "../../ipc/pages.ts";
import { desktop } from "../desktop.ts";
import { LocalServerController } from "../LocalServerController.ts";
import { ScrollFollower } from "../ScrollFollower.ts";
import { serverPageStyles } from "./ServerPage.styles.ts";
import { whileConnected } from "../whileConnected.ts";

type ServerState = LocalServerStatus["state"];

interface Toggle {
  label: string;
  icon?: string;
  variant: ButtonVariant;
}

// CONSTANTS
const kToggles: Record<ServerState, Toggle> = {
  stopped: {
    label: "Start",
    icon: "play",
    variant: "accent"
  },
  starting: {
    label: "Starting…",
    variant: "default"
  },
  running: {
    label: "Stop",
    icon: "stop",
    variant: "default"
  },
  stopping: {
    label: "Stopping…",
    variant: "default"
  },
  failed: {
    label: "Start again",
    icon: "play",
    variant: "accent"
  }
};
const kBusy = html`<jolly-spinner></jolly-spinner>`;

@customElement("desktop-server")
export class ServerPage extends LitElement {
  static override styles = serverPageStyles;

  @state()
  declare _lines: readonly LogLine[];

  @state()
  declare _projects: readonly ListedProject[];

  @state()
  declare _error: string | null;

  @state()
  declare _tab: string;

  @query(".log")
  declare _log: HTMLElement | null;

  #server = new LocalServerController(
    this,
    (status) => this.#showStatus(status)
  );
  #follower = new ScrollFollower(this, () => this._log);
  #seen: LogLine | null = null;

  constructor() {
    super();
    this._lines = [];
    this._projects = [];
    this._error = null;
    this._tab = "projects";
    whileConnected(this, () => desktop.logs.on("line", (line) => {
      this._lines = [...this._lines, line].slice(-LOG_LINES_KEPT);
    }));
    whileConnected(this, () => desktop.projects.on(
      "changed",
      () => this.#loadProjects()
    ));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void desktop.logs.read().then((lines) => {
      this._lines = lines;
      this.#seen = lines.at(-1) ?? null;
    });
  }

  protected override willUpdate(): void {
    if (this._tab === "logs") {
      this.#seen = this._lines.at(-1) ?? null;
    }
  }

  override render(): TemplateResult {
    const unseen = this.#unseenErrors();

    return html`
      <main>
        ${this.#header()}
        ${this._error === null ? nothing : html`
          <p class="alert" role="alert">
            <span>${this._error}</span>
            <button class="link" @click=${() => {
              this._error = null;
            }}>Dismiss</button>
          </p>
        `}
        <jolly-tabs
          .value=${this._tab}
          @jolly-tab-change=${(event: CustomEvent<JollyTabChangeDetail>) => {
            this._tab = event.detail.value;
          }}
        >
          <jolly-tab value="projects" label="Projects">
            <div class="panel">${this.#projectsPanel()}</div>
          </jolly-tab>
          <jolly-tab
            value="logs"
            label="Logs"
            badge=${unseen === 0 ? "" : String(unseen)}
          >
            <div class="panel">${this.#logPanel()}</div>
          </jolly-tab>
        </jolly-tabs>
      </main>
    `;
  }

  #header(): TemplateResult {
    const server = this.#server;

    return html`
      <header>
        <span class="dot" data-state=${server.status.state}></span>
        <div class="headline" role="status">
          <span class="state">${server.label}</span>
          ${this.#statusDetail(server.status)}
        </div>
        ${this.#toggleButton()}
      </header>
    `;
  }

  #statusDetail(
    status: LocalServerStatus
  ): TemplateResult | typeof nothing {
    if (status.state === "running") {
      return html`<span class="url">${status.url}</span>`;
    }
    if (status.state === "failed") {
      return html`
        <span class="failure">
          ${status.message}
          <button class="link" @click=${() => this.#showLogs()}>
            Show logs
          </button>
        </span>
      `;
    }

    return nothing;
  }

  #toggleButton(): TemplateResult {
    const server = this.#server;
    const toggle = kToggles[server.status.state];

    return html`
      <jolly-button
        .icon=${toggle.icon}
        .variant=${toggle.variant}
        ?disabled=${server.busy}
        @click=${() => this.#run(() => server.toggle())}
      >${toggle.label}</jolly-button>
    `;
  }

  #projectsPanel(): TemplateResult {
    const { status, owned } = this.#server;
    if (status.state !== "running") {
      return this.#serverEmptyState(status.state);
    }
    if (!owned) {
      return emptyState(
        html`<jolly-icon name="lock"></jolly-icon>`,
        "No owner yet",
        "Create the owner in the Connections window to manage the projects."
      );
    }
    if (this._projects.length === 0) {
      return emptyState(
        html`<jolly-icon name="folder"></jolly-icon>`,
        "No project yet",
        "Create a project or add a folder that holds one.",
        this.#projectActions()
      );
    }

    const count = this._projects.length;

    return html`
      <div class="toolbar">
        <span class="count">
          ${count} ${count === 1 ? "project" : "projects"}
        </span>
        ${this.#projectActions()}
      </div>
      <div class="projects">
        ${this._projects.map((project) => this.#project(project))}
      </div>
    `;
  }

  #serverEmptyState(
    state: Exclude<ServerState, "running">
  ): TemplateResult {
    switch (state) {
      case "starting":
        return emptyState(
          kBusy,
          "Starting the local server",
          "Its projects appear here once it is running."
        );
      case "stopping":
        return emptyState(
          kBusy,
          "Stopping the local server",
          "Its projects come back when it starts again."
        );
      case "stopped":
        return emptyState(
          html`<jolly-icon name="stop"></jolly-icon>`,
          "The local server is stopped",
          "Start it to open and manage its projects.",
          this.#toggleButton()
        );
      case "failed":
        return emptyState(
          html`<jolly-icon name="error"></jolly-icon>`,
          "The local server could not start",
          "Its log tells what went wrong.",
          html`
            <jolly-button @click=${() => this.#showLogs()}>
              Show logs
            </jolly-button>
          `
        );
    }
  }

  #projectActions(): TemplateResult {
    return html`
      <jolly-button
        icon="folder"
        @click=${() => this.#run(() => desktop.projects.add())}
      >Add folder…</jolly-button>
      <jolly-button
        icon="plus"
        variant="accent"
        @click=${() => this.#run(() => desktop.projects.create())}
      >Create…</jolly-button>
    `;
  }

  #project(
    project: ListedProject
  ): TemplateResult {
    const unavailable = project.unavailable !== null;

    return html`
      <section
        aria-label=${project.slug}
        ?data-unavailable=${unavailable}
      >
        <span
          class="tile"
          style="--hue: ${tileHue(project.slug)}"
          aria-hidden="true"
        >${project.slug.charAt(0).toUpperCase()}</span>
        <span class="name">
          <span class="slug">${project.slug}</span>
          ${project.unavailable === null ? nothing : html`
            <span class="unavailable">${project.unavailable}</span>
          `}
          <span class="detail root" title=${project.root}>
            <span>${project.root}</span>
          </span>
        </span>
        <jolly-button
          class="forget"
          @click=${() => this.#run(() => desktop.projects.forget(project.slug))}
        >Forget</jolly-button>
        <jolly-button
          variant="accent"
          ?disabled=${unavailable}
          @click=${() => this.#run(() => desktop.projects.open(project.slug))}
        >Open</jolly-button>
      </section>
    `;
  }

  #logPanel(): TemplateResult {
    return html`
      <div class="output">
        <div
          class="log"
          role="log"
          aria-label="Server output"
          @scroll=${() => this.#follower.track()}
        >${
          this._lines.map((line) => html`<div class=${line.stream}>${line.text}</div>`)
        }</div>
        ${this.#follower.following ? nothing : html`
          <jolly-button
            class="jump"
            variant="accent"
            @click=${() => this.#follower.jump()}
          >Jump to latest</jolly-button>
        `}
      </div>
    `;
  }

  #unseenErrors(): number {
    const start = this.#seen === null ? 0 : this._lines.indexOf(this.#seen) + 1;

    return this._lines
      .slice(start)
      .filter((line) => line.stream === "stderr")
      .length;
  }

  #showLogs(): void {
    this._tab = "logs";
  }

  #showStatus(
    status: LocalServerStatus
  ): void {
    if (status.state === "running") {
      this.#loadProjects();
    }
    else {
      this._projects = [];
    }
  }

  #loadProjects(): void {
    void this.#run(async() => {
      this._projects = await desktop.projects.list();
    });
  }

  async #run(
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

function emptyState(
  visual: TemplateResult,
  title: string,
  text: string,
  action: TemplateResult | typeof nothing = nothing
): TemplateResult {
  return html`
    <div class="empty">
      <div class="ring">${visual}</div>
      <p class="title">${title}</p>
      <p>${text}</p>
      ${action === nothing ? nothing : html`
        <div class="actions">${action}</div>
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

declare global {
  interface HTMLElementTagNameMap {
    "desktop-server": ServerPage;
  }
}
