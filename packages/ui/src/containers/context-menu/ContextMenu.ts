// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query
} from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";

// Import Internal Dependencies
import { contextMenuStyles } from "./ContextMenu.styles.ts";
import { contextMenuKeyAction } from "./contextMenuKeys.ts";
import {
  SubmenuController,
  levelItems
} from "./SubmenuController.ts";
import { emitContainerEvent } from "../events.ts";
import { deepActiveElement } from "../../core/dom.ts";
import { PopoverController } from "../../interaction/popover/PopoverController.ts";
import type {
  AnchorAlign,
  AnchorRect
} from "../../core/geometry/anchoredPosition.ts";
import "../../icon/Icon.ts";
import type { IconName } from "../../icon/registry.ts";
import { revealOverflowTitle } from "../../interaction/overflowTitle.ts";

export interface ContextMenuSwatch {
  /**
   * Any CSS colour, drawn over a checkerboard.
   */
  color: string;
  ring?: string;
}

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: IconName;
  /**
   * Drawn in the icon column instead of the icon.
   */
  swatch?: ContextMenuSwatch;
  disabled?: boolean;
  intent?: "danger";
  shortcut?: string;
  checked?: boolean;
  items?: readonly ContextMenuEntry[];
}

export type ContextMenuEntry = ContextMenuItem | "separator";

@customElement("jolly-context-menu")
export class ContextMenu extends LitElement {
  static override styles = contextMenuStyles;

  @property({ attribute: false })
  declare items: readonly ContextMenuEntry[];

  @property({ type: String })
  declare label: string;

  @property({ type: String })
  declare align: AnchorAlign;

  @property({ type: Boolean })
  declare hover: boolean;

  @property({ type: Number })
  declare gap: number;

  @query(".menu")
  declare _menu: HTMLElement;

  #anchor: HTMLElement | AnchorRect = {
    top: 0,
    bottom: 0,
    left: 0,
    right: 0
  };
  #invoker: HTMLElement | null = null;
  #chosen: string | null = null;
  #pressed = false;
  #showOnRelease = false;

  #popup = new PopoverController(this, {
    anchor: () => this.#anchor,
    popover: () => this._menu,
    gap: () => this.gap,
    align: () => this.align,
    openOnHover: {},
    closeOnHoverLeave: {},
    onClose: () => this.#settle(),
    onReposition: () => this.#submenus.reposition()
  });

  #submenus = new SubmenuController(this, {
    root: () => this._menu
  });

  constructor() {
    super();
    this.items = [];
    this.label = "";
    this.align = "start";
    this.hover = false;
    this.gap = 0;
  }

  get open(): boolean {
    return this.#popup.open;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(
      "pointerdown",
      this.#onPointerDown,
      true
    );
    window.addEventListener(
      "pointerup",
      this.#onPointerUp,
      true
    );
    window.addEventListener(
      "pointercancel",
      this.#onPointerUp,
      true
    );
  }

  override disconnectedCallback(): void {
    window.removeEventListener(
      "pointerdown",
      this.#onPointerDown,
      true
    );
    window.removeEventListener(
      "pointerup",
      this.#onPointerUp,
      true
    );
    window.removeEventListener(
      "pointercancel",
      this.#onPointerUp,
      true
    );
    this.#pressed = false;
    this.#showOnRelease = false;
    super.disconnectedCallback();
  }

  openAt(
    x: number,
    y: number
  ): void {
    this.#openAgainst({
      top: y,
      bottom: y,
      left: x,
      right: x
    });
  }

  openBelow(
    trigger: HTMLElement
  ): void {
    this.#openAgainst(trigger);
  }

  readonly onTriggerClick = (
    event: MouseEvent
  ): void => {
    const trigger = enabledTrigger(event);
    if (trigger !== null) {
      this.openBelow(trigger);
    }
  };

  readonly onTriggerPointerEnter = (
    event: PointerEvent
  ): void => {
    const trigger = enabledTrigger(event);
    if (!this.hover || trigger === null) {
      return;
    }
    if (!this._menu.matches(":popover-open")) {
      this.#anchor = trigger;
    }
    this.#popup.onPointerEnter(event);
  };

  readonly onTriggerPointerLeave = (
    event: PointerEvent
  ): void => {
    if (this.hover) {
      this.#popup.onPointerLeave(event);
    }
  };

  #openAgainst(
    anchor: HTMLElement | AnchorRect
  ): void {
    this.#anchor = anchor;
    this.#chosen = null;
    this.#submenus.closeAll();
    this.performUpdate();
    if (this._menu.matches(":popover-open")) {
      this.#popup.reposition();
      this.#focusFirst();

      return;
    }
    if (this.#pressed) {
      this.#showOnRelease = true;

      return;
    }

    this.#show();
  }

  close(): void {
    this.#showOnRelease = false;
    this.#popup.hide();
  }

  #show(): void {
    this.#popup.show();
    this.#focusFirst();
  }

  readonly #onBeforeToggle = (
    event: ToggleEvent
  ): void => {
    if (event.newState === "open") {
      this.#invoker = deepActiveElement();
    }
    this.#popup.onBeforeToggle(event);
  };

  readonly #onPointerDown = (): void => {
    this.#pressed = true;
  };

  readonly #onPointerUp = (): void => {
    this.#pressed = false;
    if (!this.#showOnRelease) {
      return;
    }

    this.#showOnRelease = false;
    if (!this._menu.matches(":popover-open")) {
      this.#show();
    }
  };

  override render(): TemplateResult {
    return html`
      <div
        class="menu overlay-motion"
        popover
        role="menu"
        aria-label=${this.label === "" ? nothing : this.label}
        @beforetoggle=${this.#onBeforeToggle}
        @toggle=${this.#popup.onToggle}
        @pointerenter=${this.hover ? this.#popup.onPointerEnter : nothing}
        @pointerleave=${this.hover ? this.#popup.onPointerLeave : nothing}
        @keydown=${this.#onKeyDown}
      >
        ${this.#renderEntries(this.items, "")}
      </div>
    `;
  }

  #renderEntries(
    entries: readonly ContextMenuEntry[],
    path: string
  ): TemplateResult[] {
    const withIcons = entries.some(
      (entry) => entry !== "separator" &&
        (
          entry.icon !== undefined ||
          entry.swatch !== undefined ||
          entry.checked !== undefined
        )
    );

    return entries.map((entry, index) => {
      if (entry === "separator") {
        return html`<div class="separator" role="separator"></div>`;
      }

      return entry.items === undefined ?
        this.#renderItem(entry, withIcons) :
        this.#renderBranch(entry, entry.items, withIcons, `${path}${index}`);
    });
  }

  #renderItem(
    item: ContextMenuItem,
    withIcons: boolean
  ): TemplateResult {
    return html`
      <button
        class=${item.intent === "danger" ? "item danger" : "item"}
        type="button"
        role=${item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
        aria-checked=${item.checked === undefined ? nothing : String(item.checked)}
        tabindex="-1"
        ?disabled=${item.disabled === true}
        @click=${() => this.#choose(item.id)}
        @pointerenter=${this.#onItemEnter}
        @pointermove=${focusCurrentTarget}
      >
        ${this.#renderContent(item, withIcons)}
      </button>
    `;
  }

  #renderBranch(
    item: ContextMenuItem,
    entries: readonly ContextMenuEntry[],
    withIcons: boolean,
    key: string
  ): TemplateResult {
    const empty = entries.every((entry) => entry === "separator");

    return html`
      <div class="branch" role="none">
        <button
          class="item"
          type="button"
          role="menuitem"
          tabindex="-1"
          aria-haspopup="menu"
          aria-expanded=${this.#submenus.expanded(key) ? "true" : "false"}
          data-submenu=${key}
          ?disabled=${item.disabled === true || empty}
          @click=${this.#onBranchClick}
          @pointerenter=${this.#onItemEnter}
          @pointermove=${focusCurrentTarget}
        >
          ${this.#renderContent(item, withIcons)}
          <jolly-icon
            class="chevron"
            name="chevron"
            aria-hidden="true"
          ></jolly-icon>
        </button>
        <div
          class="menu overlay-motion"
          popover
          role="menu"
          aria-label=${item.label}
          @beforetoggle=${this.#submenus.onBeforeToggle}
          @toggle=${this.#submenus.onToggle}
          @pointerenter=${this.#submenus.cancelHover}
        >
          ${this.#renderEntries(entries, `${key}/`)}
        </div>
      </div>
    `;
  }

  #renderContent(
    item: ContextMenuItem,
    withIcons: boolean
  ): TemplateResult {
    return html`
      ${withIcons ? renderLead(item) : nothing}
      <span
        class="label"
        @pointerenter=${revealOverflowTitle}
      >${item.label}</span>
      ${item.shortcut === undefined ?
        nothing :
        html`<kbd class="shortcut">${item.shortcut}</kbd>`}
    `;
  }

  #focusFirst(): void {
    levelItems(this._menu).find(
      (button) => !button.disabled
    )?.focus();
  }

  readonly #onItemEnter = (
    event: PointerEvent
  ): void => {
    if (event.currentTarget instanceof HTMLButtonElement) {
      this.#submenus.hover(event.currentTarget);
    }
  };

  readonly #onBranchClick = (
    event: MouseEvent
  ): void => {
    if (event.currentTarget instanceof HTMLButtonElement) {
      this.#submenus.open(event.currentTarget, false);
    }
  };

  #choose(
    id: string
  ): void {
    this.#chosen = id;
    this.close();
  }

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    const path = event.composedPath();
    const menu = path.find((target) => target instanceof HTMLElement &&
      target.classList.contains("menu"));
    if (!(menu instanceof HTMLElement)) {
      return;
    }

    const buttons = levelItems(menu);
    const action = contextMenuKeyAction(
      event.key,
      buttons.map((button) => {
        return {
          enabled: !button.disabled,
          submenu: button.dataset.submenu !== undefined
        };
      }),
      buttons.findIndex((button) => path.includes(button)),
      menu !== this._menu
    );

    switch (action.kind) {
      case "focus":
        event.preventDefault();
        buttons[action.index].focus();
        break;
      case "activate":
        event.preventDefault();
        buttons[action.index].click();
        break;
      case "open":
        event.preventDefault();
        this.#submenus.open(buttons[action.index], true);
        break;
      case "back":
        event.preventDefault();
        this.#submenus.back(menu);
        break;
      case "close":
        event.preventDefault();
        this.close();
        break;
      default:
        break;
    }
  };

  #settle(): void {
    this.#submenus.closeAll();
    const invoker = this.#invoker;
    const chosen = this.#chosen;
    this.#invoker = null;
    this.#chosen = null;

    const active = deepActiveElement();
    if (
      invoker?.isConnected === true &&
      (
        active === null ||
        active === this.ownerDocument.body ||
        this.renderRoot.contains(active)
      )
    ) {
      invoker.focus();
    }
    if (chosen !== null) {
      emitContainerEvent(
        this,
        "jolly-context-action",
        { id: chosen }
      );
    }
  }
}

function enabledTrigger(
  event: Event
): HTMLElement | null {
  const trigger = event.currentTarget;

  return trigger instanceof HTMLElement && !trigger.matches(":disabled, [disabled]") ?
    trigger :
    null;
}

function renderLead(
  item: ContextMenuItem
): TemplateResult {
  const { swatch, checked } = item;
  if (checked !== undefined) {
    return html`<jolly-icon
      class="icon"
      name=${checked ? "check" : ""}
      aria-hidden="true"
    ></jolly-icon>`;
  }
  if (swatch === undefined) {
    return html`<jolly-icon
      class="icon"
      name=${item.icon ?? nothing}
      aria-hidden="true"
    ></jolly-icon>`;
  }

  return html`<span
    class="swatch"
    aria-hidden="true"
    style=${styleMap({
      "--jolly-menu-swatch-color": swatch.color,
      "--jolly-menu-swatch-ring": swatch.ring ?? null
    })}
  ></span>`;
}

function focusCurrentTarget(
  event: PointerEvent
): void {
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-context-menu": ContextMenu;
  }
}
