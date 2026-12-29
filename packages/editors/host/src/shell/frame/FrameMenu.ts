// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { registerIcon } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";

// Import Internal Dependencies
import {
  DESKTOP_FRAME_KEY,
  type DesktopFrame
} from "./DesktopFrame.ts";

type ContextAction = HTMLElementEventMap["jolly-context-action"];

registerIcon("menu", `
  <circle cx="12" cy="5" r="2" fill="currentColor" />
  <circle cx="12" cy="12" r="2" fill="currentColor" />
  <circle cx="12" cy="19" r="2" fill="currentColor" />
`);

export class FrameMenu extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
    }

    :host([hidden]) {
      display: none;
    }

    jolly-button {
      app-region: no-drag;

      --jolly-control-height: 28px;
      --jolly-icon-button-size: 28px;
      --jolly-icon-size: 18px;
      --jolly-control-bg: transparent;
      --jolly-control-bg-hover: color-mix(
        in oklab,
        var(--jolly-surface) 80%,
        transparent
      );
    }
  `;

  #frame: DesktopFrame | null = window[DESKTOP_FRAME_KEY] ?? null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.hidden = this.#frame === null;
  }

  override render(): TemplateResult | typeof nothing {
    const frame = this.#frame;
    if (frame === null) {
      return nothing;
    }

    return html`
      <jolly-button
        icon="menu"
        icon-only
        label="Menu"
        title="Menu"
        aria-haspopup="menu"
        @click=${(event: MouseEvent) => {
          void this.#openMenu(frame, event);
        }}
      ></jolly-button>
      <jolly-context-menu
        label="Menu"
        align="end"
        @jolly-context-action=${(event: ContextAction) => {
          void frame.run(event.detail.id);
        }}
      ></jolly-context-menu>
    `;
  }

  async #openMenu(
    frame: DesktopFrame,
    event: MouseEvent
  ): Promise<void> {
    const trigger = event.currentTarget;
    if (!(trigger instanceof HTMLElement)) {
      return;
    }

    const entries = await frame.menu();
    const menu = this.renderRoot.querySelector("jolly-context-menu");
    if (menu !== null) {
      menu.items = entries;
      menu.openBelow(trigger);
    }
  }
}

customElements.define("jolly-frame-menu", FrameMenu);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-frame-menu": FrameMenu;
  }
}
