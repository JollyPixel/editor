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
  property
} from "lit/decorators.js";
import type { Member } from "@jolly-pixel/accounts";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import { SettingsOpenEvent } from "../settings/SettingsOpenEvent.ts";
import { ACCOUNT_SECTION } from "../settings/SettingsSections.ts";

@customElement("studio-account")
export class AccountBadge extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      align-items: center;
    }

    jolly-button {
      --jolly-control-height: 30px;
      --jolly-control-bg: transparent;
      --jolly-control-bg-hover: color-mix(
        in oklab,
        var(--studio-board) 80%,
        transparent
      );
      --jolly-control-bg-active: var(--studio-board);
      --jolly-avatar-size: 22px;
      --jolly-avatar-presence-ring: var(--studio-window);
    }

    jolly-avatar {
      margin-inline-end: var(--jolly-space-1);
    }
  `;

  @property({ attribute: false })
  declare account: Member | null;

  @property({ attribute: false })
  declare avatar: string;

  constructor() {
    super();
    this.account = null;
    this.avatar = "";
  }

  override render(): TemplateResult | typeof nothing {
    if (this.account === null) {
      return nothing;
    }

    return html`
      <jolly-button
        data-action="account"
        title="Account settings"
        @click=${this.#openSettings}
      >
        <jolly-avatar
          peer-id=${this.account.id}
          image=${this.avatar}
          presence="online"
        ></jolly-avatar>
        <span class="account-name">${this.account.username}</span>
      </jolly-button>
    `;
  }

  readonly #openSettings = (): void => {
    this.dispatchEvent(new SettingsOpenEvent(ACCOUNT_SECTION));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-account": AccountBadge;
  }
}
