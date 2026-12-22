// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import { is } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { readDetail } from "../../core/dom.ts";
import { defaultStorageAdapter } from "../../core/storage/defaultStorage.ts";
import { NamespacedStore } from "../../core/storage/NamespacedStore.ts";
import type { StorageAdapter } from "../../core/storage/StorageAdapter.ts";
import type { JollyChangeDetail } from "../../field/events.ts";
import {
  DENSITIES,
  THEME_MODES,
  type Density,
  type ThemeMode
} from "../../theme/types.ts";
import { applyAppearance } from "./preferences.ts";

import "./DensityControl.ts";
import "./ThemeControl.ts";

export type ThemePreferencesLayout = "inline" | "stack";

@customElement("jolly-theme-preferences")
export class ThemePreferences extends LitElement {
  static override styles = css`
    :host {
      display: contents;
    }

    :host([layout="stack"]) {
      display: grid;
      gap: var(--jolly-row-gap, 4px);
    }
  `;

  @property({
    type: String,
    reflect: true
  })
  declare layout: ThemePreferencesLayout;

  @property({ attribute: false })
  declare target: HTMLElement | null;

  @property({
    type: String,
    attribute: "storage-key"
  })
  declare storageKey: string;

  @property({ attribute: false })
  declare storage: StorageAdapter;

  @property({ attribute: false })
  declare defaultTheme: ThemeMode;

  @property({ attribute: false })
  declare defaultDensity: Density;

  #store = new NamespacedStore({
    namespace: () => this.storageKey,
    storage: () => this.storage
  });

  constructor() {
    super();

    this.layout = "inline";
    this.target = null;
    this.storageKey = "";
    this.storage = defaultStorageAdapter();
    this.defaultTheme = "auto";
    this.defaultDensity = "default";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#applyPreferences();
  }

  protected override updated(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("target")) {
      this.#applyPreferences();
    }
  }

  override render(): TemplateResult {
    return html`
      <jolly-theme-control
        .value=${this.#theme()}
        @jolly-change=${this.#onThemeChange}
      ></jolly-theme-control>
      <jolly-density-control
        .value=${this.#density()}
        @jolly-change=${this.#onDensityChange}
      ></jolly-density-control>
    `;
  }

  #applyPreferences(): void {
    const target = this.#target();
    if (target === null) {
      return;
    }

    applyAppearance(
      target,
      this.#theme(),
      this.#density()
    );
  }

  #target(): HTMLElement | null {
    return this.target ?? this.closest("jolly-scope");
  }

  #theme(): ThemeMode {
    const value = this.#store.read("theme");

    return is.member(value, THEME_MODES) ? value : this.defaultTheme;
  }

  #density(): Density {
    const value = this.#store.read("density");

    return is.member(value, DENSITIES) ? value : this.defaultDensity;
  }

  #onThemeChange = (
    event: Event
  ) => {
    const detail = readDetail<JollyChangeDetail<ThemeMode>>(event);
    if (detail === null) {
      return;
    }

    this.#store.write("theme", detail.value);
    this.#applyPreferences();
  };

  #onDensityChange = (
    event: Event
  ) => {
    const detail = readDetail<JollyChangeDetail<Density>>(event);
    if (detail === null) {
      return;
    }

    this.#store.write("density", detail.value);
    this.#applyPreferences();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-theme-preferences": ThemePreferences;
  }
}
