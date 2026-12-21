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
  query
} from "lit/decorators.js";
import type { PresencePeer } from "@jolly-pixel/ui";
import { personKey } from "@jolly-pixel/ui/network";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/presence-stack";

// Import Internal Dependencies
import {
  CATALOG_PRESENCE_CHANGE,
  type CatalogPresence
} from "../../catalog/CatalogPresence.ts";
import { ChangeController } from "../ChangeController.ts";

// CONSTANTS
const kMaxWatchers = 3;
const kStopAction = "stop";

@customElement("studio-watchers")
export class Watchers extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--jolly-space-1);
      color: var(--jolly-text-muted);
    }

    :host([hidden]) {
      display: none;
    }

    jolly-presence-stack {
      --jolly-presence-stack-size: 22px;
      --jolly-presence-stack-overlap: 6px;
    }

    jolly-presence-stack::part(tooltip) {
      inset-block: calc(100% + 6px) auto;
      inset-inline: auto 0;
    }
  `;

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"] | null;

  #presence = new ChangeController<CatalogPresence>(this, CATALOG_PRESENCE_CHANGE);
  #chosen: PresencePeer | null = null;

  set presence(
    presence: CatalogPresence
  ) {
    this.#presence.attach(presence);
  }

  override willUpdate(): void {
    this.hidden = this.#watchers().length === 0;
  }

  override render(): TemplateResult | typeof nothing {
    const watchers = this.#watchers();
    if (watchers.length === 0) {
      return nothing;
    }

    return html`
      <jolly-icon name="eye" title="Watching you"></jolly-icon>
      <jolly-presence-stack
        aria-label="Watching you"
        selectable
        max=${kMaxWatchers}
        .peers=${watchers}
        @jolly-peer-select=${this.#choose}
      ></jolly-presence-stack>
      <jolly-context-menu
        label="Watcher actions"
        @jolly-context-action=${this.#stop}
      ></jolly-context-menu>
    `;
  }

  #watchers(): PresencePeer[] {
    return this.#presence.current?.people.watchers() ?? [];
  }

  readonly #choose = (
    event: HTMLElementEventMap["jolly-peer-select"]
  ): void => {
    const watcher = this.#watchers().find(
      (peer) => peer.clientId === event.detail.clientId
    );
    if (watcher === undefined || this._menu === null) {
      return;
    }

    this.#chosen = watcher;
    const { left, bottom } = this.getBoundingClientRect();
    this._menu.items = [{
      id: kStopAction,
      label: `Stop ${watcher.displayName} from watching`
    }];
    this._menu.openAt(left, bottom);
  };

  readonly #stop = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    const watcher = this.#chosen;
    this.#chosen = null;
    if (watcher !== null && event.detail.id === kStopAction) {
      this.#presence.current?.dismiss(personKey(watcher));
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-watchers": Watchers;
  }
}
