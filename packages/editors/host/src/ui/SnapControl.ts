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
import { SubscriptionController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/fields";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import { preferenceField } from "./preferenceField.ts";
import {
  ToolbarPopover,
  toolbarPopoverStyles
} from "./ToolbarPopover.ts";
import { EDITOR_TOOLBAR_VIEW_STYLES } from "./toolbarViewStyles.ts";
import "./toolbarIcons.ts";

// CONSTANTS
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
    toolbarPopoverStyles,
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
  #popover = new ToolbarPopover(this, {
    placeAgainst: () => this.renderRoot
      .querySelector(".group")
      ?.getBoundingClientRect() ?? null,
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
        ${this.#popover.renderTrigger({
          title: kSettingsLabel,
          content: html`<jolly-icon name="chevron"></jolly-icon>`,
          tool: "snap-settings",
          iconOnly: true
        })}
      </div>
      ${this.#popover.renderPopover(kSettingsLabel, html`
        <jolly-fields>
          ${this.settings.map((key) => this.#renderSetting(source, key, values[key]))}
        </jolly-fields>
      `)}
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
