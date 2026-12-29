// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import { DESKTOP_FRAME_KEY } from "./DesktopFrame.ts";
import "./FrameMenu.ts";

export class TitleBar extends LitElement {
  static override styles = css`
    :host {
      display: block;
      flex: 0 0 auto;
      height: env(titlebar-area-height, 0px);
    }

    .bar {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-2);
      box-sizing: border-box;
      width: env(titlebar-area-width, 100%);
      height: 100%;
      margin-inline-start: env(titlebar-area-x, 0px);
      padding-inline: var(--jolly-space-2) var(--jolly-space-1);
      overflow: hidden;
      color: var(--jolly-text);
      font-family: var(--jolly-font-family);
      font-size: 12px;
      app-region: drag;
      user-select: none;
    }

    .icon {
      flex: 0 0 auto;
      width: 16px;
      height: 16px;
    }

    .title {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  `;

  override render(): TemplateResult {
    const icon = window[DESKTOP_FRAME_KEY]?.icon;

    return html`
      <div class="bar">
        ${icon === undefined ? nothing : html`
          <img class="icon" src=${icon} alt="" draggable="false">
        `}
        <span class="title"><slot></slot></span>
        <jolly-frame-menu></jolly-frame-menu>
      </div>
    `;
  }
}

customElements.define("jolly-title-bar", TitleBar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-title-bar": TitleBar;
  }
}
