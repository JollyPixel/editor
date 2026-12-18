// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
  type TemplateResult
} from "lit";
import type {
  PreferenceField,
  PreferenceScope,
  Preferences
} from "@jolly-pixel/preferences";
import {
  PopoverController,
  SubscriptionController
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/fields";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import { preferenceField } from "./preferenceField.ts";
import { toolbarPickerStyles } from "./ToolbarPicker.ts";
import {
  EDITOR_TOOLBAR_POPOVER_GAP,
  EDITOR_TOOLBAR_VIEW_STYLES
} from "./toolbarViewStyles.ts";
import "./toolbarIcons.ts";

// CONSTANTS
const kPopoverId = "snap-settings";
const kSettingsLabel = "Snapping settings";

type SnapPreferences = Pick<Preferences, "values" | "assign" | "watch">;

interface SnapSource {
  preferences: SnapPreferences;
  scope: PreferenceScope;
}

export class SnapControl extends LitElement {
  static override properties: PropertyDeclarations = {
    preferences: { attribute: false },
    scope: { attribute: false },
    toggle: { type: String },
    settings: { attribute: false },
    label: { type: String }
  };

  static override styles = [
    toolbarPickerStyles,
    EDITOR_TOOLBAR_VIEW_STYLES,
    css`
      :host {
        display: inline-flex;
        flex: none;
      }

      .trigger {
        --jolly-icon-size: 10px;

        height: var(--jolly-control-height, var(--jolly-row-height, 20px));
        padding-inline: 3px;
        border-radius: 0;
        background: var(--jolly-control-bg, #2a313d);
        color: var(--jolly-text-muted, #9aa3b0);
      }

      .trigger jolly-icon {
        transform: rotate(90deg);
      }

      .popover {
        width: 260px;
        padding: var(--jolly-space-2, 8px);
      }
    `
  ];

  declare preferences: SnapPreferences | null;
  declare scope: PreferenceScope | null;
  declare toggle: string;
  declare settings: readonly string[];
  declare label: string;

  #source = new SubscriptionController<SnapSource>(
    this,
    ({ preferences, scope }) => [
      preferences.watch(scope, () => this.requestUpdate())
    ]
  );
  #popup = new PopoverController(this, {
    anchor: () => this.renderRoot.querySelector<HTMLElement>(".trigger"),
    popover: () => this.renderRoot.querySelector<HTMLElement>(".popover"),
    placeAgainst: () => this.renderRoot
      .querySelector(".group")
      ?.getBoundingClientRect() ?? null,
    gap: EDITOR_TOOLBAR_POPOVER_GAP,
    openOnHover: {},
    closeOnHoverLeave: {
      keepWhileEditing: true
    }
  });

  constructor() {
    super();
    this.preferences = null;
    this.scope = null;
    this.toggle = "snap";
    this.settings = [];
    this.label = "Snap";
  }

  override willUpdate(
    changed: PropertyValues<this>
  ): void {
    const { preferences, scope } = this;
    if (
      (changed.has("preferences") || changed.has("scope")) &&
      preferences !== null &&
      scope !== null
    ) {
      this.#source.attach({ preferences, scope });
    }
  }

  override render(): TemplateResult | typeof nothing {
    const source = this.#source.current;
    if (source === null) {
      return nothing;
    }

    const { preferences, scope } = source;
    const values: Readonly<Record<string, unknown>> = preferences.values(scope);
    const active = values[this.toggle] === true;

    return html`
      <div class="group" role="group" aria-label="Snapping">
        <jolly-button
          data-tool="snap"
          icon="view-snap"
          icon-only
          label=${this.label}
          title=${this.label}
          .pressed=${active}
          @click=${() => preferences.assign(scope, this.toggle, !active)}
        ></jolly-button>
        <button
          class="trigger"
          type="button"
          data-tool="snap-settings"
          popovertarget=${kPopoverId}
          title=${kSettingsLabel}
          aria-label=${kSettingsLabel}
          aria-haspopup="dialog"
          aria-expanded=${this.#popup.open}
          @pointerenter=${this.#popup.onPointerEnter}
          @pointerleave=${this.#popup.onPointerLeave}
        ><jolly-icon name="chevron"></jolly-icon></button>
      </div>
      <div
        class="popover"
        id=${kPopoverId}
        popover
        role="dialog"
        aria-label=${kSettingsLabel}
        @beforetoggle=${this.#popup.onBeforeToggle}
        @toggle=${this.#popup.onToggle}
        @pointerenter=${this.#popup.onPointerEnter}
        @pointerleave=${this.#popup.onPointerLeave}
      >
        <jolly-fields>
          ${this.settings.map((key) => this.#renderSetting(source, key, values[key]))}
        </jolly-fields>
      </div>
    `;
  }

  #renderSetting(
    source: SnapSource,
    key: string,
    value: unknown
  ): TemplateResult | typeof nothing {
    const { preferences, scope } = source;
    const field: PreferenceField | undefined = scope.fields[key];
    switch (field?.type) {
      case "boolean":
      case "enum":
      case "range":
        return preferenceField(field, {
          key,
          value,
          descriptionDisplay: "tooltip",
          enumControl: "buttons",
          assign: (next) => preferences.assign(scope, key, next)
        });
      default:
        return nothing;
    }
  }
}

customElements.define("jolly-editor-snap-control", SnapControl);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-snap-control": SnapControl;
  }
}
