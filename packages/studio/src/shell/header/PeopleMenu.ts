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
import { PEOPLE_PREFERENCES } from "@jolly-pixel/editor.host/preferences";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  SubscriptionController,
  type ContextMenuEntry
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";

// CONSTANTS
const { options: kChoices } = PEOPLE_PREFERENCES.fields.shown;

@customElement("studio-people-menu")
export class PeopleMenu extends LitElement {
  static override styles = css`
    :host {
      display: flex;
    }

    jolly-button {
      --jolly-control-height: 30px;
      --jolly-icon-button-size: 30px;
      --jolly-icon-size: 18px;
      --jolly-control-bg: transparent;
      --jolly-control-bg-hover: color-mix(
        in oklab,
        var(--studio-board) 80%,
        transparent
      );
      --jolly-control-bg-active: var(--studio-board);
    }
  `;

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"];

  #preferences = new SubscriptionController<Preferences>(
    this,
    (preferences) => [
      preferences.watch(PEOPLE_PREFERENCES, () => this.requestUpdate())
    ]
  );

  set preferences(
    preferences: Preferences
  ) {
    if (preferences !== this.#preferences.current) {
      this.#preferences.attach(preferences);
      this.requestUpdate();
    }
  }

  override render(): TemplateResult | typeof nothing {
    const preferences = this.#preferences.current;
    if (preferences === null) {
      return nothing;
    }
    const { shown } = preferences.values(PEOPLE_PREFERENCES);
    const choice = kChoices.find(({ value }) => value === shown);
    const label = `Show people: ${choice?.label}`;

    return html`
      <jolly-button
        icon=${shown === "everyone" ? "users" : "users-off"}
        icon-only
        label=${label}
        title=${label}
        aria-haspopup="menu"
        @click=${this.#open}
      ></jolly-button>
      <jolly-context-menu
        label="Show people"
        align="end"
        .items=${kChoices.map(({ value, label: name }): ContextMenuEntry => {
          return {
            id: value,
            label: name,
            checked: value === shown
          };
        })}
        @jolly-context-action=${this.#choose}
      ></jolly-context-menu>
    `;
  }

  readonly #open = (
    event: MouseEvent
  ): void => {
    this._menu.onTriggerClick(event);
  };

  readonly #choose = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    const choice = kChoices.find(({ value }) => value === event.detail.id);
    if (choice !== undefined) {
      this.#preferences.attached.assign(
        PEOPLE_PREFERENCES,
        "shown",
        choice.value
      );
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-people-menu": PeopleMenu;
  }
}
