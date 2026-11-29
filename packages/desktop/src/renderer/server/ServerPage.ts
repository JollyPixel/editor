// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/button";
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
import { rowStyles } from "../rowStyles.ts";
import { whileConnected } from "../whileConnected.ts";

// CONSTANTS
const kFollowSlackPx = 8;

@customElement("desktop-server")
export class ServerPage extends LitElement {
  static override styles = [
    rowStyles,
    css`
      :host {
        display: block;
        flex: 1;
        min-height: 0;
        color: var(--jolly-text);
      }

      main {
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: var(--jolly-space-2);
        height: 100%;
        padding: var(--jolly-space-3);
      }

      header {
        display: flex;
        align-items: center;
        gap: var(--jolly-space-2);
      }

      jolly-tabs {
        flex: 1;
        min-height: 0;
      }

      .panel {
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: var(--jolly-space-2);
        height: 100%;
        padding-top: var(--jolly-space-2);
      }

      .log {
        flex: 1;
        overflow: auto;
        padding: var(--jolly-space-2);
        border: 1px solid var(--jolly-border);
        border-radius: var(--jolly-radius-sm);
        background: var(--jolly-surface-sunken);
        font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
        font-size: 12px;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        user-select: text;
      }

      .stderr {
        color: var(--jolly-danger);
      }

      .app {
        color: var(--jolly-text-muted);
      }

      .toolbar {
        display: flex;
        justify-content: flex-end;
        gap: var(--jolly-space-2);
      }

      .projects {
        display: flex;
        flex-direction: column;
        gap: var(--jolly-space-2);
        overflow: auto;
      }

      .empty {
        color: var(--jolly-text-muted);
      }
    `
  ];

  @state()
  declare _lines: readonly LogLine[];

  @state()
  declare _projects: readonly ListedProject[];

  @state()
  declare _error: string | null;

  @query(".log")
  declare _log: HTMLElement | null;

  #server = new LocalServerController(
    this,
    (status) => this.#showStatus(status)
  );
  #following = true;

  constructor() {
    super();
    this._lines = [];
    this._projects = [];
    this._error = null;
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
    });
  }

  protected override willUpdate(
    changedProperties: PropertyValues<this>
  ): void {
    if (changedProperties.has("_lines") && this._log !== null) {
      const log = this._log;
      this.#following =
        log.scrollHeight - log.scrollTop - log.clientHeight < kFollowSlackPx;
    }
  }

  protected override updated(
    changedProperties: PropertyValues<this>
  ): void {
    if (changedProperties.has("_lines") && this.#following && this._log) {
      this._log.scrollTop = this._log.scrollHeight;
    }
  }

  override render(): TemplateResult {
    const server = this.#server;

    return html`
      <main>
        <header>
          <span class="name">
            Local server
            <span class="detail" role="status">${this.#statusDetail()}</span>
          </span>
          <jolly-button
            ?disabled=${server.busy}
            @click=${() => this.#run(() => server.toggle())}
          >${server.running ? "Stop" : "Start"}</jolly-button>
        </header>
        <jolly-tabs value="projects">
          <jolly-tab value="projects" label="Projects">
            <div class="panel">${this.#projectsPanel()}</div>
          </jolly-tab>
          <jolly-tab value="logs" label="Logs">
            <div class="panel">
              <div class="log" role="log" aria-label="Server output">${
                this._lines.map((line) => html`<div class=${line.stream}>${line.text}</div>`)
              }</div>
            </div>
          </jolly-tab>
        </jolly-tabs>
        ${this._error === null ? nothing : html`
          <p class="error" role="alert">${this._error}</p>
        `}
      </main>
    `;
  }

  #projectsPanel(): TemplateResult {
    if (!this.#server.running) {
      return html`
        <p class="empty">Start the local server to manage its projects.</p>
      `;
    }
    if (!this.#server.owned) {
      return html`
        <p class="empty">
          Create the owner in the Connections window to manage the projects.
        </p>
      `;
    }

    return html`
      <div class="toolbar">
        <jolly-button
          icon="folder"
          @click=${() => this.#run(() => desktop.projects.add())}
        >Add folder…</jolly-button>
        <jolly-button
          icon="plus"
          variant="accent"
          @click=${() => this.#run(() => desktop.projects.create())}
        >Create…</jolly-button>
      </div>
      <div class="projects">
        ${this._projects.length === 0 ?
          html`<p class="empty">No project yet: create one or add a folder.</p>` :
          this._projects.map((project) => this.#project(project))}
      </div>
    `;
  }

  #project(
    project: ListedProject
  ): TemplateResult {
    return html`
      <section aria-label=${project.slug}>
        <span class="name">
          ${project.slug}
          <span class="detail" title=${project.root}>${project.root}</span>
          ${project.unavailable === null ? nothing : html`
            <span class="error">${project.unavailable}</span>
          `}
        </span>
        <jolly-button
          @click=${() => this.#run(() => desktop.projects.forget(project.slug))}
        >Forget</jolly-button>
        <jolly-button
          variant="accent"
          ?disabled=${project.unavailable !== null}
          @click=${() => this.#run(() => desktop.projects.open(project.slug))}
        >Open</jolly-button>
      </section>
    `;
  }

  #statusDetail(): string {
    const { label, status } = this.#server;

    return status.state === "running" ? `${label} on ${status.url}` : label;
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

declare global {
  interface HTMLElementTagNameMap {
    "desktop-server": ServerPage;
  }
}
