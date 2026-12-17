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
  type ContextMenuEntry,
  type ContextMenuItem,
  type IconName
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";

// Import Internal Dependencies
import type { MapAction } from "../../keybindings/mapActions.ts";
import { VOXEL_MAP_PREFERENCES } from "../../preferences.ts";
import type {
  EditorState,
  ViewSettings,
  ViewStore
} from "../../state/index.ts";
import {
  LIGHTING_OPTIONS,
  lightingOption
} from "./lightingOptions.ts";
import "./viewIcons.ts";

export interface ViewBarEditing {
  state: {
    view: Pick<ViewStore, "settings" | "update" | "subscribe">;
    shortcuts: Pick<EditorState["shortcuts"], "format" | "label" | "subscribe">;
  };
  environment: Pick<PreviewEnvironment, "linked" | "subscribe">;
}

type Effect = "shadows" | "ambientOcclusion" | "blockLight" | "glow" | "reflections";
type MenuName = typeof kMenuNames[number];

interface EffectOption {
  value: Effect;
  label: string;
  action?: MapAction;
}

interface ViewChoice {
  item: ContextMenuItem;
  patch: Partial<ViewSettings>;
}

interface ViewMenu {
  entries: ContextMenuEntry[];
  choices: ViewChoice[];
}

interface MenuButton {
  icon: IconName;
  label: string;
  disabled?: boolean;
}

// CONSTANTS
const kFields = VOXEL_MAP_PREFERENCES.fields;
const kEffects: readonly EffectOption[] = [
  {
    value: "shadows",
    label: kFields.shadows.label
  },
  {
    value: "ambientOcclusion",
    label: kFields.ambientOcclusion.label
  },
  {
    value: "blockLight",
    label: kFields.blockLight.label
  },
  {
    value: "glow",
    label: kFields.glow.label,
    action: "view.glow"
  },
  {
    value: "reflections",
    label: kFields.reflections.label
  }
];
const kMenuNames = ["lighting", "effects", "overlays"] as const;
const kMenus: Record<MenuName, (editing: ViewBarEditing) => ViewMenu> = {
  lighting: lightingMenu,
  effects: effectsMenu,
  overlays: overlaysMenu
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
    lighting: this.#createMenu("lighting", "Lighting"),
    effects: this.#createMenu("effects", "Effects"),
    overlays: this.#createMenu("overlays", "Overlays")
  };

  #editing = new SubscriptionController<ViewBarEditing>(this, ({ state, environment }) => {
    const repaint = (): void => this.requestUpdate();

    return [
      state.view.subscribe("change", repaint),
      state.shortcuts.subscribe(repaint),
      environment.subscribe("change", repaint)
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
        this.#menus[name].items = kMenus[name](editing).entries;
      }
    }
  }

  override render(): TemplateResult | typeof nothing {
    const editing = this.#editing.current;
    if (editing === null) {
      return nothing;
    }

    const { view, shortcuts } = editing.state;
    const { settings } = view;
    const lighting = lightingOption(settings.lighting);
    const gridTitle = shortcuts.label("Grid", "view.grid");

    return html`
      <div class="group" role="group" aria-label="Lighting">
        ${this.#menuButton("lighting", {
          icon: lighting.icon,
          label: editing.environment.linked ?
            "Lighting comes from the linked environment" :
            `Lighting: ${lighting.label}`,
          disabled: editing.environment.linked
        })}
        ${this.#menuButton("effects", {
          icon: "view-effects",
          label: "Effects"
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Display">
        <jolly-button
          data-tool="grid"
          icon="view-grid"
          icon-only
          label=${gridTitle}
          title=${gridTitle}
          .pressed=${settings.grid}
          @click=${() => view.update({ grid: !settings.grid })}
        ></jolly-button>
        ${this.#menuButton("overlays", {
          icon: "eye",
          label: "Overlays"
        })}
      </div>
      ${Object.values(this.#menus)}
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

    const choice = kMenus[name](editing).choices.find(({ item }) => item.id === id);
    if (choice !== undefined) {
      editing.state.view.update(choice.patch);
    }
  }
}

function lightingMenu(): ViewMenu {
  return flatMenu(LIGHTING_OPTIONS.map(({ value, label, icon }): ViewChoice => {
    return {
      item: {
        id: value,
        label,
        icon
      },
      patch: { lighting: value }
    };
  }));
}

function effectsMenu(
  editing: ViewBarEditing
): ViewMenu {
  const { settings } = editing.state.view;

  return flatMenu(kEffects.map(({ value, label, action }): ViewChoice => {
    return {
      item: {
        id: value,
        label,
        checked: settings[value],
        shortcut: shortcut(editing, action)
      },
      patch: { [value]: !settings[value] }
    };
  }));
}

function overlaysMenu(
  editing: ViewBarEditing
): ViewMenu {
  const { settings } = editing.state.view;
  const chunkBounds: ViewChoice = {
    item: {
      id: "chunkBounds",
      label: kFields.chunkBounds.label,
      checked: settings.chunkBounds,
      shortcut: shortcut(editing, "view.chunkBounds")
    },
    patch: { chunkBounds: !settings.chunkBounds }
  };
  const inspector = kFields.inspector.options.map(({ value, label }): ViewChoice => {
    return {
      item: {
        id: `inspector:${value}`,
        label,
        checked: settings.inspector === value
      },
      patch: { inspector: value }
    };
  });

  return {
    entries: [
      chunkBounds.item,
      {
        id: "inspector",
        label: kFields.inspector.label,
        shortcut: shortcut(editing, "view.inspector"),
        items: inspector.map(({ item }) => item)
      }
    ],
    choices: [chunkBounds, ...inspector]
  };
}

function flatMenu(
  choices: ViewChoice[]
): ViewMenu {
  return {
    entries: choices.map(({ item }) => item),
    choices
  };
}

function shortcut(
  editing: ViewBarEditing,
  action: MapAction | undefined
): string | undefined {
  return action === undefined ?
    undefined :
    editing.state.shortcuts.format(action) ?? undefined;
}

customElements.define("voxel-view-bar", ViewBar);

declare global {
  interface HTMLElementTagNameMap {
    "voxel-view-bar": ViewBar;
  }
}
