// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import { titleBarInsets } from "./titleBarInsets.ts";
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
      height: 100%;
      ${titleBarInsets(css`var(--jolly-space-2)`)}
      overflow: hidden;
      color: var(--jolly-text-muted);
      app-region: drag;
      user-select: none;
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
    return html`
      <div class="bar">
        <jolly-frame-menu></jolly-frame-menu>
        <span class="title"><slot></slot></span>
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
