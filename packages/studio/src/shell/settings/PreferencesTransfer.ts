// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  state
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/toolbar";
import "@jolly-pixel/ui/elements/message";
import { errorMessage } from "@jolly-pixel/utils";
import { pickFiles } from "@jolly-pixel/utils/dom";
import type { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { PreferencesFile } from "../../preferences/PreferencesFile.ts";
import { settingsStyles } from "./settingsStyles.ts";

@customElement("studio-preferences-transfer")
export class PreferencesTransfer extends LitElement {
  static override styles = settingsStyles;

  @property({ attribute: false })
  declare preferences: Preferences | null;

  @property({ attribute: false })
  declare scopes: PreferenceScopes | null;

  @state()
  declare _status: TemplateResult | typeof nothing;

  constructor() {
    super();
    this.preferences = null;
    this.scopes = null;
    this._status = nothing;
  }

  override render(): TemplateResult {
    const ready = this.preferences !== null && this.scopes !== null;

    return html`
      <jolly-toolbar label="Preferences file">
        <jolly-button
          data-action="export-preferences"
          icon="export"
          title="Saves every preference and shortcut to a JSON file"
          ?disabled=${!ready}
          @click=${this.#export}
        >Export preferences</jolly-button>
        <jolly-button
          data-action="import-preferences"
          icon="import"
          title="Replaces the preferences and shortcuts the file holds"
          ?disabled=${!ready}
          @click=${this.#pick}
        >Import preferences…</jolly-button>
      </jolly-toolbar>
      ${this._status}
    `;
  }

  readonly #export = (): void => {
    if (this.preferences !== null && this.scopes !== null) {
      PreferencesFile.export(this.preferences, this.scopes).toDownload().save();
    }
  };

  readonly #pick = async(): Promise<void> => {
    const [file] = await pickFiles({
      accept: ".json,application/json"
    });
    if (file === undefined || this.preferences === null || this.scopes === null) {
      return;
    }

    try {
      const imported = await PreferencesFile.read(file, this.scopes);
      imported.applyTo(this.preferences);
      this._status = html`<p role="status">${imported.size === 0 ?
        "The file holds no preferences this project knows." :
        `Preferences imported from "${file.name}".`}</p>`;
    }
    catch (error) {
      this._status = html`<jolly-message tone="danger" flush role="alert">
        Preferences not imported: ${errorMessage(error)}
      </jolly-message>`;
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-preferences-transfer": PreferencesTransfer;
  }
}
