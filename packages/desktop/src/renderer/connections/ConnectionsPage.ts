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
  state
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/button";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { RemoteServer } from "../../ipc/pages.ts";
import { desktop } from "../desktop.ts";
import { LocalServerController } from "../LocalServerController.ts";
import { cardStyles } from "../cardStyles.ts";
import { whileConnected } from "../whileConnected.ts";
import "./OwnerForm.ts";
import "./RemoteForm.ts";

type Editing = RemoteServer | "new" | null;

@customElement("desktop-connections")
export class ConnectionsPage extends LitElement {
  static override styles = [
    cardStyles,
    css`
      :host {
        display: flex;
        justify-content: center;
        padding: var(--jolly-space-6) var(--jolly-space-3);
        color: var(--jolly-text);
      }

      main {
        display: flex;
        flex-direction: column;
        gap: var(--jolly-space-3);
        width: min(520px, 100%);
      }

      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: var(--jolly-space-3);
      }

      h2 {
        margin: 0;
        font-size: inherit;
      }
    `
  ];

  @state()
  declare _remotes: readonly RemoteServer[];

  @state()
  declare _editing: Editing;

  @state()
  declare _error: string | null;

  #server = new LocalServerController(this);

  constructor() {
    super();
    this._remotes = [];
    this._editing = null;
    this._error = null;
    whileConnected(this, () => desktop.remotes.on(
      "changed",
      () => this.#loadRemotes()
    ));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#loadRemotes();
  }

  override render(): TemplateResult {
    const server = this.#server;
    const editing = this._editing;

    return html`
      <main>
        <h1>JollyPixel</h1>
        <section aria-label="Local server">
          <span class="name">
            Local server
            <span class="detail" role="status">${server.label}</span>
          </span>
          <jolly-button
            ?disabled=${server.busy}
            @click=${() => this.#run(() => server.toggle())}
          >${server.running ? "Stop" : "Start"}</jolly-button>
          <jolly-button
            @click=${() => this.#run(() => desktop.localServer.openWindow())}
          >Manage</jolly-button>
          <jolly-button
            variant="accent"
            ?disabled=${!server.owned}
            @click=${() => this.#run(() => desktop.localServer.open())}
          >Open</jolly-button>
        </section>
        ${server.awaitingOwner ?
          html`<desktop-owner-form></desktop-owner-form>` :
          nothing}
        <header>
          <h2>Servers</h2>
          <jolly-button
            icon="plus"
            ?disabled=${editing !== null}
            @click=${() => this.#edit("new")}
          >Add server</jolly-button>
        </header>
        ${editing === "new" ? this.#form(null) : nothing}
        ${this._remotes.map((remote) => (
          editing !== "new" && editing?.id === remote.id ?
            this.#form(remote) :
            this.#remote(remote)
        ))}
        ${this.#failure()}
      </main>
    `;
  }

  #remote(
    remote: RemoteServer
  ): TemplateResult {
    return html`
      <section aria-label=${remote.label}>
        <span class="name">
          ${remote.label}
          <span class="detail">${remote.url}</span>
        </span>
        <jolly-button
          icon="pencil"
          icon-only
          label="Edit"
          title="Edit"
          ?disabled=${this._editing !== null}
          @click=${() => this.#edit(remote)}
        ></jolly-button>
        <jolly-button
          icon="trash"
          icon-only
          label="Remove"
          title="Remove"
          @click=${() => void this.#remove(remote)}
        ></jolly-button>
        <jolly-button
          variant="accent"
          @click=${() => this.#run(() => desktop.remotes.open(remote.id))}
        >Open</jolly-button>
      </section>
    `;
  }

  #form(
    remote: RemoteServer | null
  ): TemplateResult {
    return html`
      <desktop-remote-form
        .remote=${remote}
        @remote-form-close=${() => this.#edit(null)}
      ></desktop-remote-form>
    `;
  }

  #failure(): TemplateResult | typeof nothing {
    const { status } = this.#server;
    const message = status.state === "failed" ? status.message : this._error;

    return message === null ? nothing : html`
      <p class="error" role="alert">${message}</p>
    `;
  }

  #loadRemotes(): void {
    void this.#run(async() => {
      this._remotes = await desktop.remotes.list();
    });
  }

  #edit(
    editing: Editing
  ): void {
    this._editing = editing;
  }

  async #remove(
    remote: RemoteServer
  ): Promise<void> {
    const confirmed = await showConfirm({
      title: `Remove ${remote.label}?`,
      message: "The app forgets this server, signs out of it and clears " +
        "what it stored for it.",
      confirmLabel: "Remove",
      danger: true
    });
    if (confirmed) {
      await this.#run(() => desktop.remotes.remove(remote.id));
    }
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
    "desktop-connections": ConnectionsPage;
  }
}
