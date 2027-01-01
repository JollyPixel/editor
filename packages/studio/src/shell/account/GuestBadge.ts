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
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import type { StudioGuest } from "../../accounts/StudioGuest.ts";

@customElement("studio-guest")
export class GuestBadge extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-2);
    }

    .guest-name {
      margin-inline-start: var(--jolly-space-2);
      color: var(--jolly-text-muted);
    }

    jolly-button {
      --jolly-control-height: 30px;
    }
  `;

  @property({ attribute: false })
  declare guest: Pick<StudioGuest, "identity" | "signIn"> | null;

  constructor() {
    super();
    this.guest = null;
  }

  override render(): TemplateResult | typeof nothing {
    const { guest } = this;
    if (guest === null) {
      return nothing;
    }

    return html`
      <span
        class="guest-name"
        title="You are watching as a guest"
      >${guest.identity.username}</span>
      <jolly-button
        data-action="sign-in"
        variant="accent"
        @click=${() => void guest.signIn()}
      >Sign in</jolly-button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-guest": GuestBadge;
  }
}
