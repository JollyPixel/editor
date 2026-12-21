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
import type { PresencePeer } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import { personKey } from "@jolly-pixel/ui/network";

@customElement("studio-playing-notice")
export class PlayingNotice extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--jolly-space-3);
      height: 100%;
      color: var(--jolly-text-muted);
    }

    jolly-avatar {
      width: 48px;
      height: 48px;
    }

    p {
      margin: 0;
    }

    b {
      color: var(--jolly-text);
    }
  `;

  @property({ attribute: false })
  declare player: PresencePeer | null;

  @property({ type: Boolean })
  declare playable: boolean;

  constructor() {
    super();
    this.player = null;
    this.playable = false;
  }

  override render(): TemplateResult | typeof nothing {
    const { player } = this;
    if (player === null) {
      return nothing;
    }

    return html`
      <jolly-avatar
        peer-id=${personKey(player)}
        color=${player.color}
        image=${player.avatar ?? ""}
      ></jolly-avatar>
      <p role="status"><b>${player.displayName}</b> is playing</p>
      ${this.playable ? html`
        <jolly-button @click=${this.#play}>Stop following and play</jolly-button>
      ` : nothing}
    `;
  }

  readonly #play = (): void => {
    this.dispatchEvent(new CustomEvent("in-eye-play", {
      bubbles: true,
      composed: true
    }));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-playing-notice": PlayingNotice;
  }

  interface HTMLElementEventMap {
    "in-eye-play": CustomEvent;
  }
}
