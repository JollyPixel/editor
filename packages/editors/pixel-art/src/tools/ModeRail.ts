// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import type { ShortcutLabels } from "@jolly-pixel/controls";
import type { Mode } from "@jolly-pixel/pixel-draw.renderer";
import { SubscriptionController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/rail";

// Import Internal Dependencies
import {
  renderIcon,
  type GlyphName
} from "../shared/icons.ts";
import type { PixelArtAction } from "../keybindings/PixelArtKeyBindings.ts";
import { iconStyles } from "../shared/icon.styles.ts";
import { railButtonStyles } from "../shared/railButton.styles.ts";
import {
  DEFAULT_TOOL_OPTIONS,
  toolOptionsChanged,
  type ToolOption,
  type ToolOptionName,
  type ToolOptions
} from "./toolOptions.ts";

interface ModeVariant {
  option: ToolOptionName;
  icon: GlyphName;
  label: string;
  offLabel: string;
  action?: PixelArtAction;
}

interface ModeToggle {
  option: ToolOptionName;
  icon: GlyphName;
  label: string;
  badge: string;
}

interface ModeItem {
  mode: Mode;
  action: PixelArtAction;
  icon: GlyphName;
  label: string;
  variant?: ModeVariant;
  uvToggle?: ModeToggle;
}

interface FlyoutButton {
  icon: GlyphName;
  label: string;
  pressed?: boolean;
  option: ToolOption;
  action?: PixelArtAction;
}

// CONSTANTS
const kModeItems: ModeItem[] = [
  {
    mode: "move",
    action: "toolMove",
    icon: "move",
    label: "Move"
  },
  {
    mode: "paint",
    action: "toolPaint",
    icon: "paint",
    label: "Paint",
    variant: {
      option: "pickColor",
      icon: "eyedropper",
      label: "Pick color",
      offLabel: "Paint",
      action: "toolPickColor"
    }
  },
  {
    mode: "erase",
    action: "toolErase",
    icon: "eraser",
    label: "Erase"
  },
  {
    mode: "fill",
    action: "toolFill",
    icon: "fill",
    label: "Fill",
    variant: {
      option: "fillGlobal",
      icon: "fillGlobal",
      label: "Global",
      offLabel: "Neighbor"
    },
    uvToggle: {
      option: "fillUvClip",
      icon: "uv",
      label: "Clip to UV",
      badge: "UV"
    }
  },
  {
    mode: "select",
    action: "toolSelect",
    icon: "select",
    label: "Select",
    variant: {
      option: "selectShape",
      icon: "wand",
      label: "Shape",
      offLabel: "Rectangle"
    }
  },
  {
    mode: "uv",
    action: "toolUv",
    icon: "uv",
    label: "UV"
  }
];

function blurTarget(
  event: Event
): void {
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur();
  }
}

@customElement("mode-rail")
export class ModeRail extends LitElement {
  static override styles = [
    iconStyles,
    railButtonStyles,
    css`
      jolly-rail {
        background: transparent;
      }

      .rail-item.open .rail-flyout,
      .rail-item:focus-within .rail-flyout {
        max-width: 84px;
      }

      .rail-badge {
        position: absolute;
        top: 1px;
        right: 2px;
        color: currentcolor;
        font-size: 8px;
        font-weight: 700;
        line-height: 11px;
        pointer-events: none;
      }

      .rail-btn.has-flyout .tooltip {
        top: -4px;
        transform: translateY(-100%);
      }
    `
  ];

  @property({ type: String })
  declare mode: Mode;

  @property({ attribute: false, hasChanged: toolOptionsChanged })
  declare options: ToolOptions;

  @property({ attribute: false })
  declare uvMode: boolean;

  @property({ attribute: false })
  declare fillClip: boolean;

  @property({ attribute: false })
  declare unavailableModes: ReadonlySet<Mode>;

  #hoveredMode: Mode | null = null;
  readonly #shortcuts = new SubscriptionController<ShortcutLabels<PixelArtAction>>(
    this,
    (shortcuts) => [shortcuts.subscribe(() => this.requestUpdate())]
  );

  constructor() {
    super();
    this.mode = "paint";
    this.options = DEFAULT_TOOL_OPTIONS;
    this.uvMode = true;
    this.fillClip = true;
    this.unavailableModes = new Set();
  }

  get shortcuts(): ShortcutLabels<PixelArtAction> | null {
    return this.#shortcuts.current;
  }

  set shortcuts(
    shortcuts: ShortcutLabels<PixelArtAction>
  ) {
    this.#shortcuts.attach(shortcuts);
  }

  #emit<T>(
    type: string,
    detail: T
  ): void {
    this.dispatchEvent(new CustomEvent<T>(type, {
      bubbles: true,
      composed: true,
      detail
    }));
    this.#hover(null);
  }

  #hover(
    mode: Mode | null
  ): void {
    this.#hoveredMode = mode;
    this.requestUpdate();
  }

  #tooltip(
    label: string,
    action: PixelArtAction | undefined
  ): string {
    return action === undefined ?
      label :
      this.shortcuts?.label(label, action) ?? label;
  }

  #flyoutButtons(
    item: ModeItem
  ): FlyoutButton[] {
    const buttons: FlyoutButton[] = [];
    const { variant, uvToggle } = item;
    if (variant) {
      const on = this.options[variant.option];
      buttons.push({
        icon: on ? item.icon : variant.icon,
        label: on ? variant.offLabel : variant.label,
        action: on ? undefined : variant.action,
        option: {
          name: variant.option,
          value: !on
        }
      });
    }
    if (uvToggle && this.fillClip) {
      const on = this.options[uvToggle.option];
      buttons.push({
        icon: uvToggle.icon,
        label: uvToggle.label,
        pressed: on,
        option: {
          name: uvToggle.option,
          value: !on
        }
      });
    }

    return buttons;
  }

  #renderFlyout(
    buttons: FlyoutButton[]
  ) {
    if (buttons.length === 0) {
      return nothing;
    }

    return html`
      <div class="rail-flyout" part="rail-flyout">
        ${buttons.map(({ icon, label, pressed, option, action }) => html`
          <button
            class=${classMap({ "rail-btn": true, active: pressed === true })}
            part="rail-flyout-button"
            data-option=${option.name}
            title=${this.#tooltip(label, action)}
            aria-label=${label}
            aria-pressed=${pressed ?? nothing}
            @click=${(event: MouseEvent) => {
              this.#emit<ToolOption>("tool-option-change", option);
              blurTarget(event);
            }}
          >
            ${renderIcon(icon)}
          </button>
        `)}
      </div>
    `;
  }

  #renderItem(
    item: ModeItem
  ) {
    const { mode, action, icon, label, variant, uvToggle } = item;
    const unavailable = this.unavailableModes.has(mode);
    const flyoutButtons = unavailable ?
      [] :
      this.#flyoutButtons(item);
    const displayIcon = variant && this.options[variant.option] ? variant.icon : icon;
    const showBadge = uvToggle && this.fillClip && this.options[uvToggle.option];

    return html`
      <div
        class=${classMap({ "rail-item": true, open: this.#hoveredMode === mode })}
        @mouseenter=${() => this.#hover(mode)}
        @mouseleave=${() => this.#hover(null)}
      >
        <button
          class=${classMap({
            "rail-btn": true,
            "has-flyout": flyoutButtons.length > 0,
            active: this.mode === mode
          })}
          part="mode-button"
          aria-label=${label}
          aria-pressed=${this.mode === mode}
          ?disabled=${unavailable}
          @click=${(event: MouseEvent) => {
            this.#emit<Mode>("mode-change", mode);
            blurTarget(event);
          }}
        >
          ${renderIcon(displayIcon)}
          ${showBadge ?
            html`<span class="rail-badge" part="uv-clip-badge">${uvToggle.badge}</span>` :
            nothing}
          <span class="tooltip">${this.#tooltip(label, action)}</span>
        </button>
        ${this.#renderFlyout(flyoutButtons)}
      </div>
    `;
  }

  override render() {
    const items = kModeItems.filter(
      (item) => item.mode !== "uv" || this.uvMode
    );

    return html`
      <jolly-rail role="group" aria-label="Drawing mode">
        ${items.map((item) => this.#renderItem(item))}
      </jolly-rail>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "mode-rail": ModeRail;
  }

  interface HTMLElementEventMap {
    "mode-change": CustomEvent<Mode>;
    "tool-option-change": CustomEvent<ToolOption>;
  }
}
