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
  DialogRequest,
  type Dialog
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/dialog";

// Import Internal Dependencies
import type {
  Welcome,
  WelcomePath
} from "../welcome/Welcome.ts";
import { renderBody } from "./renderBody.ts";
import { welcomeStyles } from "./WelcomeElement.styles.ts";

@customElement("jolly-lantern-welcome")
export class WelcomeElement extends LitElement {
  static override styles = welcomeStyles;

  @query("jolly-dialog")
  declare _dialog: Dialog;

  @query(".path[data-recommended]")
  declare _recommended: HTMLButtonElement | null;

  @state()
  declare _welcome: Welcome | null;

  #request = new DialogRequest<WelcomePath>(this, {
    dialog: () => this._dialog,
    focus: () => this._recommended
  });

  constructor() {
    super();
    this._welcome = null;
  }

  async ask(
    welcome: Welcome,
    signal: AbortSignal
  ): Promise<WelcomePath | null> {
    if (signal.aborted) {
      return null;
    }

    this._welcome = welcome;
    const cancel = (): void => this.#request.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      return await this.#request.open();
    }
    finally {
      signal.removeEventListener("abort", cancel);
    }
  }

  override render(): TemplateResult {
    const welcome = this._welcome;

    return html`
      <jolly-dialog heading=${welcome?.title ?? ""} size="lg">
        ${welcome === null ? nothing : this.#renderBody(welcome)}
      </jolly-dialog>
    `;
  }

  #renderBody(
    welcome: Welcome
  ): TemplateResult {
    return html`
      <div class="intro">
        ${renderBody(welcome.body)}
      </div>
      <div class="paths" role="group" aria-label="Ways to start">
        ${welcome.paths.map((path) => this.#renderPath(path, path === welcome.recommended))}
      </div>
    `;
  }

  #renderPath(
    path: WelcomePath,
    recommended: boolean
  ): TemplateResult {
    return html`
      <button
        type="button"
        class="path"
        data-path=${path.id}
        ?data-recommended=${recommended}
        @click=${() => this.#request.confirm(path)}
      >
        <span class="path-text">
          <span class="path-head">
            <span class="path-title">${path.title}</span>
            ${recommended ? html`<span class="tag recommended">Recommended</span>` : nothing}
            ${path.effort === null ? nothing : html`<span class="tag">${path.effort}</span>`}
          </span>
          <span class="path-body">${path.body}</span>
        </span>
        <svg
          class="chevron"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        ><path d="M9 6l6 6-6 6"></path></svg>
      </button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-lantern-welcome": WelcomeElement;
  }
}
