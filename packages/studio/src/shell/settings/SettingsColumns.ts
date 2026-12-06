// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import { customElement } from "lit/decorators.js";

// Import Internal Dependencies
import { settingsColumnsStyles } from "./settingsStyles.ts";

@customElement("studio-settings-columns")
export class SettingsColumns extends LitElement {
  static override styles = [settingsColumnsStyles, css`
    :host {
      display: block;
    }

    .column {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-4);
      min-width: 0;
    }
  `];

  override render(): TemplateResult {
    return html`
      <div class="columns split">
        <div class="column"><slot name="start"></slot></div>
        <div class="column"><slot name="end"></slot></div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-settings-columns": SettingsColumns;
  }
}
