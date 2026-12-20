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
import type { Preferences } from "@jolly-pixel/preferences";
import type { PreferenceScopes } from "@jolly-pixel/server";
import { peerIdentity } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/separator";
import { pickFiles } from "@jolly-pixel/utils/dom";

// Import Internal Dependencies
import { roleLabel } from "../../accounts/roleLabel.ts";
import { settingsStyles } from "./settingsStyles.ts";
import "./PreferencesTransfer.ts";

export interface AvatarChangeDetail {
  image: File;
}

@customElement("studio-account-settings")
export class AccountSettings extends LitElement {
  static override styles = [settingsStyles, css`
    :host {
      gap: var(--jolly-space-4);
    }

    .profile {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-4);
      padding: var(--jolly-space-3);
      border-inline-start: 3px solid var(--peer);
      border-radius: var(--jolly-radius-md);
      background: color-mix(in oklab, var(--peer) 12%, var(--jolly-surface-raised));
    }

    .portrait {
      position: relative;
      display: flex;
      flex: 0 0 auto;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      cursor: pointer;
    }

    jolly-avatar {
      --jolly-avatar-size: 96px;
    }

    .portrait:hover jolly-avatar,
    .portrait:focus-visible jolly-avatar {
      filter: brightness(1.1);
    }

    .portrait:focus-visible {
      outline: 2px solid var(--jolly-accent-fill);
      outline-offset: 2px;
    }

    .portrait jolly-icon {
      position: absolute;
      inset-block-end: 0;
      inset-inline-end: 0;
      box-sizing: border-box;
      width: 28px;
      height: 28px;
      padding: 6px;
      border-radius: 50%;
      background: var(--jolly-accent-fill);
      color: var(--jolly-text-on-fill);

      --jolly-icon-tone-strength: 0%;
    }

    .identity {
      display: flex;
      flex-direction: column;
      align-items: start;
      gap: var(--jolly-space-2);
      min-width: 0;
    }

    .username {
      overflow: hidden;
      max-width: 100%;
      font-size: 1.5em;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .role {
      display: inline-flex;
      align-items: center;
      gap: var(--jolly-space-1);
      padding: 2px var(--jolly-space-2);
      border-radius: 999px;
      background: var(--jolly-control-bg);
      color: var(--jolly-text-muted);
    }

    .role.owner {
      background: color-mix(in oklab, var(--jolly-accent-fill) 22%, transparent);
      color: var(--jolly-accent-text);
    }

    .role jolly-icon {
      width: 12px;
      height: 12px;
    }

    section > jolly-button {
      align-self: start;
    }
  `];

  @property({ attribute: false })
  declare account: Member | null;

  @property({ attribute: false })
  declare preferences: Preferences | null;

  @property({ attribute: false })
  declare scopes: PreferenceScopes | null;

  constructor() {
    super();
    this.account = null;
    this.preferences = null;
    this.scopes = null;
  }

  override render(): TemplateResult {
    return html`
      ${this.#profile()}
      <section aria-label="Preferences file">
        <jolly-separator
          label="Preferences file"
          description="Carry your preferences and shortcuts to another browser or server."
        ></jolly-separator>
        <studio-preferences-transfer
          .preferences=${this.preferences}
          .scopes=${this.scopes}
        ></studio-preferences-transfer>
      </section>
      ${this.account === null ? nothing : html`
        <section aria-label="Session">
          <jolly-separator
            label="Session"
            description="Signing out closes your session in this browser only."
          ></jolly-separator>
          <jolly-button
            data-action="sign-out"
            variant="danger"
            icon="sign-out"
            @click=${this.#signOut}
          >Sign out</jolly-button>
        </section>
      `}
    `;
  }

  #profile(): TemplateResult | typeof nothing {
    const { account } = this;
    if (account === null) {
      return nothing;
    }
    const { color } = peerIdentity(account.username, account.id);

    return html`
      <section aria-label="Profile">
        <jolly-separator label="Profile"></jolly-separator>
        <div class="profile" style=${`--peer: ${color}`}>
          <button
            class="portrait"
            type="button"
            data-action="change-avatar"
            title="Change avatar…"
            aria-label="Change avatar…"
            @click=${this.#pick}
          >
            <jolly-avatar
              peer-id=${account.id}
              image=${account.avatar ?? ""}
            ></jolly-avatar>
            <jolly-icon name="pencil"></jolly-icon>
          </button>
          <div class="identity">
            <span class="username">${account.username}</span>
            ${account.owner ?
              html`<span class="role owner">
                <jolly-icon name="crown"></jolly-icon>Owner
              </span>` :
              html`<span class="role">${roleLabel(account.role)}</span>`}
          </div>
        </div>
      </section>
    `;
  }

  readonly #pick = async(): Promise<void> => {
    const [image] = await pickFiles({
      accept: "image/*"
    });
    if (image === undefined) {
      return;
    }

    this.dispatchEvent(new CustomEvent<AvatarChangeDetail>("avatar-change", {
      bubbles: true,
      composed: true,
      detail: {
        image
      }
    }));
  };

  readonly #signOut = (): void => {
    this.dispatchEvent(new CustomEvent("sign-out", {
      bubbles: true,
      composed: true
    }));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-account-settings": AccountSettings;
  }

  interface HTMLElementEventMap {
    "avatar-change": CustomEvent<AvatarChangeDetail>;
    "sign-out": CustomEvent<undefined>;
  }
}
