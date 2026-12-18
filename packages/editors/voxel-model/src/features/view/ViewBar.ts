// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import type { PreviewEnvironment } from "@jolly-pixel/asset.environment/client";
import {
  EDITOR_TOOLBAR_POPOVER_GAP,
  EDITOR_TOOLBAR_VIEW_STYLES
} from "@jolly-pixel/editor.host/ui";
import {
  SubscriptionController,
  type ContextMenu,
  type ContextMenuItem,
  type IconName
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";

// Import Internal Dependencies
import {
  isLit,
  type ViewSettingsStore
} from "../../state/index.ts";
import { VOXEL_MODEL_PREFERENCES } from "../../preferences.ts";
import type { ModelEditing } from "../../scene/ModelEditorScene.ts";
import "../reference/ReferenceControl.ts";
import type { ReferenceControlImages } from "../reference/ReferenceControl.ts";
import {
  LIGHTING_OPTIONS,
  lightingOption
} from "./lightingOptions.ts";
import {
  VIEW_ANGLES,
  VIEW_ANGLE_NAMES
} from "./viewAngles.ts";
import type { BlockFraming } from "./BlockFraming.ts";

export interface ViewBarEditing {
  view: Pick<ViewSettingsStore, "settings" | "update" | "subscribe">;
  environment: Pick<PreviewEnvironment, "linked" | "subscribe">;
  snapping: Pick<
    ModelEditing["snapping"],
    "preferences" | "toggleField" | "settings" | "subscribe"
  >;
  shortcuts: Pick<ModelEditing["shortcuts"], "label" | "format" | "subscribe">;
  framing: Pick<BlockFraming, "lookFrom">;
  reference: ReferenceControlImages;
}

type Effect = "shadows" | "reflections" | "glow";
type MenuName = typeof kMenuNames[number];

interface EffectOption {
  value: Effect;
  label: string;
  needsLight: boolean;
}

interface ViewChoice {
  item: ContextMenuItem;
  choose(): void;
}

interface MenuButton {
  icon: IconName;
  label: string;
  disabled?: boolean;
}

interface ViewToggle {
  field: "grid" | "highlights";
  icon: IconName;
  label: string;
}

// CONSTANTS
const kEffects: readonly EffectOption[] = [
  {
    value: "shadows",
    label: "Shadows",
    needsLight: true
  },
  {
    value: "reflections",
    label: "Reflections",
    needsLight: true
  },
  {
    value: "glow",
    label: "Glow",
    needsLight: false
  }
];
const kMenuNames = ["camera", "lighting", "effects"] as const;
const kMenus: Record<MenuName, (editing: ViewBarEditing) => ViewChoice[]> = {
  camera: cameraChoices,
  lighting: lightingChoices,
  effects: effectChoices
};

export class ViewBar extends LitElement {
  static override styles = [
    EDITOR_TOOLBAR_VIEW_STYLES,
    css`
      :host {
        display: flex;
        align-items: center;
      }
    `
  ];

  readonly #menus: Record<MenuName, ContextMenu> = {
    camera: this.#createMenu("camera", "Camera angle"),
    lighting: this.#createMenu("lighting", "Lighting"),
    effects: this.#createMenu("effects", "Effects")
  };

  #editing = new SubscriptionController<ViewBarEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();

    return [
      editing.view.subscribe("change", repaint),
      editing.environment.subscribe("change", repaint),
      editing.snapping.subscribe(repaint),
      editing.shortcuts.subscribe(repaint)
    ];
  });

  attach(
    editing: ViewBarEditing
  ): void {
    this.#editing.attach(editing);
  }

  override willUpdate(): void {
    const editing = this.#editing.current;
    if (editing !== null) {
      for (const name of kMenuNames) {
        this.#menus[name].items = kMenus[name](editing).map(({ item }) => item);
      }
    }
  }

  override render(): TemplateResult | typeof nothing {
    const editing = this.#editing.current;
    if (editing === null) {
      return nothing;
    }

    const active = lightingOption(editing.view.settings.lighting);

    return html`
      <div class="group" role="group" aria-label="Camera">
        ${this.#menuButton("camera", {
          icon: "view-angle",
          label: "Camera angle"
        })}
        <jolly-model-editor-reference-control
          .images=${editing.reference}
        ></jolly-model-editor-reference-control>
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Lighting">
        ${this.#menuButton("lighting", {
          icon: active.icon,
          label: editing.environment.linked ?
            "Lighting comes from the linked environment" :
            `Lighting: ${active.label}`,
          disabled: editing.environment.linked
        })}
        ${this.#menuButton("effects", {
          icon: "view-effects",
          label: "Effects"
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Display">
        ${this.#toggle(editing, {
          field: "grid",
          icon: "view-grid",
          label: "Grid"
        })}
        ${this.#toggle(editing, {
          field: "highlights",
          icon: "view-highlights",
          label: "Highlights"
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <jolly-editor-snap-control
        label=${editing.shortcuts.label("Snap", "transform.snap")}
        toggle=${editing.snapping.toggleField}
        .preferences=${editing.snapping.preferences}
        .scope=${VOXEL_MODEL_PREFERENCES}
        .settings=${editing.snapping.settings}
      ></jolly-editor-snap-control>
      ${Object.values(this.#menus)}
    `;
  }

  #toggle(
    editing: ViewBarEditing,
    toggle: ViewToggle
  ): TemplateResult {
    const { field, icon, label } = toggle;
    const { view } = editing;
    const active = view.settings[field];

    return html`
      <jolly-button
        data-tool=${field}
        icon=${icon}
        icon-only
        label=${label}
        title=${label}
        .pressed=${active}
        @click=${() => view.update({ [field]: !active })}
      ></jolly-button>
    `;
  }

  #menuButton(
    name: MenuName,
    button: MenuButton
  ): TemplateResult {
    const menu = this.#menus[name];

    return html`
      <jolly-button
        data-tool=${name}
        icon=${button.icon}
        icon-only
        label=${button.label}
        title=${button.label}
        aria-haspopup="menu"
        ?disabled=${button.disabled ?? false}
        @click=${menu.onTriggerClick}
        @pointerenter=${menu.onTriggerPointerEnter}
        @pointerleave=${menu.onTriggerPointerLeave}
      ></jolly-button>
    `;
  }

  #createMenu(
    name: MenuName,
    label: string
  ): ContextMenu {
    const menu = document.createElement("jolly-context-menu");
    menu.id = `${name}-menu`;
    menu.label = label;
    menu.align = "start";
    menu.hover = true;
    menu.gap = EDITOR_TOOLBAR_POPOVER_GAP;
    menu.addEventListener("jolly-context-action", (event) => this.#choose(name, event.detail.id));

    return menu;
  }

  #choose(
    name: MenuName,
    id: string
  ): void {
    const editing = this.#editing.current;
    if (editing === null) {
      return;
    }

    kMenus[name](editing).find(({ item }) => item.id === id)?.choose();
  }
}

function cameraChoices(
  editing: ViewBarEditing
): ViewChoice[] {
  const { framing, shortcuts } = editing;

  return VIEW_ANGLE_NAMES.map((angle): ViewChoice => {
    const { label, icon } = VIEW_ANGLES[angle];

    return {
      item: {
        id: angle,
        label,
        icon,
        shortcut: shortcuts.format(`view.${angle}`) ?? undefined
      },
      choose: () => framing.lookFrom(angle)
    };
  });
}

function lightingChoices(
  editing: ViewBarEditing
): ViewChoice[] {
  const { view } = editing;

  return LIGHTING_OPTIONS.map(({ value, label, icon }): ViewChoice => {
    return {
      item: {
        id: value,
        label,
        icon
      },
      choose: () => view.update({ lighting: value })
    };
  });
}

function effectChoices(
  editing: ViewBarEditing
): ViewChoice[] {
  const { view } = editing;
  const { settings } = view;
  const lit = isLit(settings);

  return kEffects.map(({ value, label, needsLight }): ViewChoice => {
    return {
      item: {
        id: value,
        label,
        checked: settings[value],
        disabled: needsLight && !lit
      },
      choose: () => view.update({ [value]: !settings[value] })
    };
  });
}

customElements.define("jolly-model-editor-view-bar", ViewBar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-model-editor-view-bar": ViewBar;
  }
}
