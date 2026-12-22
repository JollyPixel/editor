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
  query,
  state
} from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";

// Import Internal Dependencies
import { emitContainerEvent } from "../events.ts";
import type {
  Tab,
  TabStatus
} from "./Tab.ts";
import { tabsStyles } from "./Tabs.styles.ts";
import { TabStrip } from "./TabStrip.ts";
import { detachesFrom } from "./detachesFrom.ts";
import { isButtonElement } from "../../core/dom.ts";
import { resolveDropIndex } from "../../interaction/drag/dropIndex.ts";
import {
  GRABBING_CLASS,
  ensureGrabbingStyles
} from "../../interaction/drag/grabbing.ts";
import { SlidingReorder } from "../../interaction/drag/SlidingReorder.ts";
import {
  startPointerDragSession,
  type PointerDragSessionHandle
} from "../../interaction/pointer/PointerDragSession.ts";
import { RovingFocus } from "../../interaction/focus/RovingFocus.ts";
import "../../icon/Icon.ts";

// CONSTANTS
let kTabsId = 0;
const kModifiedDescription = "Unsaved changes";
const kDetachedDescription = "In a separate window";
const kStatusDescriptions: Record<TabStatus, string | null> = {
  idle: null,
  busy: "Loading",
  failed: "Failed to load"
};
const kModifiedMarker = html`<span class="marker modified" part="modified" aria-hidden="true"></span>`;
const kFailedMarker = html`
  <jolly-icon class="marker failed" part="failed" name="warning" aria-hidden="true"></jolly-icon>
`;
const kFailedCorner = html`<span class="marker corner failed" part="failed" aria-hidden="true">!</span>`;
const kDetachedCorner = html`<span class="marker corner detached" part="detached" aria-hidden="true"></span>`;
const kLoadingLine = html`<span class="loading" part="loading" aria-hidden="true"></span>`;
const kDragThreshold = 4;

export type TabsOrientation = "horizontal" | "vertical";

export type TabsVariant = "default" | "skew" | "line";

@customElement("jolly-tabs")
export class Tabs extends LitElement {
  static override styles = [
    tabsStyles
  ];

  @property({ type: String })
  declare value: string;

  @property({ type: String, reflect: true })
  declare orientation: TabsOrientation;

  @property({ type: String, reflect: true })
  declare variant: TabsVariant;

  @property({ type: Boolean, reflect: true })
  declare reorderable: boolean;

  @state()
  declare _tabs: Tab[];

  @state()
  declare _dragging: Tab | null;

  @state()
  declare _detaching: boolean;

  @query("slot:not([name])")
  declare _slot: HTMLSlotElement;

  #generatedId: string;
  #session: PointerDragSessionHandle | null = null;
  #roving = new RovingFocus(this, ".label");

  constructor() {
    super();

    this.value = "";
    this.orientation = "horizontal";
    this.variant = "default";
    this.reorderable = false;
    this._tabs = [];
    this._dragging = null;
    this._detaching = false;
    this.#generatedId = `jolly-tabs-${++kTabsId}`;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#session?.cancel();
    this.#session = null;
  }

  override render(): TemplateResult {
    return html`
      <div class="strip" part="strip">
        <div
          class="list"
          part="list"
          role="tablist"
          aria-orientation=${this.orientation}
          @keydown=${this.#onKeyDown}
        >
          ${repeat(
            this._tabs,
            (tab) => tab,
            (tab, index) => this.#renderItem(tab, index)
          )}
        </div>
        <slot name="list-end"></slot>
      </div>
      <div class="panels">
        <slot @slotchange=${this.#onSlotChange}></slot>
      </div>
    `;
  }

  #renderItem(
    tab: Tab,
    index: number
  ): TemplateResult {
    const selected = tab.value === this.value;
    const line = this.variant === "line";
    const compact = tab.iconOnly || line;
    const icon = tab.icon === "" ?
      nothing :
      html`
        <span class="icon-slot"><jolly-icon class="icon" name=${tab.icon} aria-hidden="true"></jolly-icon>${
          iconMarkers(tab)
        }</span>
      `;
    const text = compact ?
      nothing :
      html`<span class="text">${tab.label}</span>`;
    const marker = tab.icon === "" ? tabMarker(tab) : nothing;
    const dragging = tab === this._dragging;
    const detaching = dragging && this._detaching;

    return html`
      <div
        class="item"
        part=${tabParts(selected, dragging, detaching, tab.detached)}
        ?data-marked=${marker !== nothing}
        ?data-closable=${tab.closable}
        ?data-action=${tab.action !== ""}
        ?data-detaching=${detaching}
        ?data-detached=${tab.detached}
        ?data-disabled=${tab.disabled}
        ?data-selected=${selected}
        ?data-fixed=${tab.fixed}
      >
        <button
          id=${this.#buttonId(index)}
          class="label"
          type="button"
          role="tab"
          aria-controls=${this.#panelId(index)}
          aria-selected=${String(selected)}
          aria-label=${compact ? tab.label : nothing}
          aria-description=${tabDescription(tab)}
          aria-busy=${tab.status === "busy" ? "true" : nothing}
          aria-disabled=${tab.disabled ? "true" : nothing}
          tabindex=${selected ? "0" : "-1"}
          title=${tabTitle(tab, line)}
          data-index=${index}
          @click=${this.#onSelect}
          @dblclick=${this.#onDoubleClick}
          @mousedown=${this.#onMouseDown}
          @auxclick=${this.#onAuxClick}
          @contextmenu=${this.#onContextMenu}
          @pointerdown=${this.#onPointerDown}
        >${icon}${text}${tab.badge === "" ?
          nothing :
          html`<span class="badge" part="badge">${tab.badge}</span>`
        }${tab.closable ? nothing : marker}</button>
        ${line ? lineTip(tab) : nothing}
        ${tab.status === "busy" ? kLoadingLine : nothing}
        ${tab.action === "" ? nothing : html`
          <span class="action-anchor"><button
            class="action"
            part=${selected ? "action action-selected" : "action"}
            type="button"
            tabindex="-1"
            aria-label=${`${tab.actionLabel || tab.action} ${tab.label}`}
            title=${tab.actionLabel || nothing}
            data-index=${index}
            @click=${this.#onActionClick}
          ><jolly-icon name=${tab.action} aria-hidden="true"></jolly-icon></button></span>
        `}
        ${tab.closable ? html`
          <button
            class="close"
            part=${selected ? "close close-selected" : "close"}
            type="button"
            tabindex="-1"
            aria-label=${`Close ${tab.label}`}
            ?disabled=${tab.disabled}
            data-index=${index}
            @click=${this.#onCloseClick}
          >${marker}<jolly-icon name="close" aria-hidden="true"></jolly-icon></button>
        ` : nothing}
      </div>
    `;
  }

  protected override willUpdate(
    changed: Map<PropertyKey, unknown>
  ): void {
    this.#refreshTabs();
    if (changed.has("value") || changed.has("_tabs")) {
      this.value = this.#strip().active(this.value);
    }
  }

  protected override updated(): void {
    this.#synchroniseTabs();
  }

  #onSlotChange = () => {
    this.#refreshTabs();
  };

  #refreshTabs(): void {
    const slot = this._slot;
    if (!slot) {
      return;
    }

    const tabs = slot.assignedElements({ flatten: true })
      .filter((element): element is Tab => element.tagName === "JOLLY-TAB");
    const unchanged = tabs.length === this._tabs.length &&
      tabs.every((tab, index) => tab === this._tabs[index]);
    if (unchanged) {
      return;
    }

    this.#session?.cancel();
    this._tabs = tabs;
  }

  #strip(): TabStrip {
    return new TabStrip(this._tabs.map((tab) => {
      return {
        key: tab.value,
        disabled: tab.disabled,
        fixed: tab.fixed
      };
    }));
  }

  #synchroniseTabs(): void {
    for (let index = 0; index < this._tabs.length; index++) {
      const tab = this._tabs[index];
      tab.active = tab.value === this.value && !tab.disabled;
      tab.id = this.#panelId(index);
      tab.setAttribute(
        "aria-labelledby",
        this.#buttonId(index)
      );
    }
  }

  #onPointerDown = (
    event: PointerEvent
  ) => {
    if (
      event.button !== 0 ||
      this.#session !== null ||
      !isButtonElement(event.currentTarget)
    ) {
      return;
    }

    const from = Number(event.currentTarget.dataset.index);
    const tab = this._tabs[from];
    const strip = this.#strip();
    const segment = strip.segment(from);
    const items = [
      ...this.renderRoot.querySelectorAll<HTMLElement>(".item")
    ];
    if (tab === undefined || tab.disabled || segment === null) {
      return;
    }

    const reorderable = this.reorderable && segment.end - segment.start >= 2;
    const detachable = tab.detachable;
    if (!(reorderable || detachable)) {
      return;
    }

    const axis = this.orientation === "horizontal" ? "x" : "y";
    const orientation = this.orientation;
    const list = this.renderRoot.querySelector<HTMLElement>(".list");
    let reorder: SlidingReorder | null = null;
    let current: number | null = null;

    ensureGrabbingStyles();
    this.#session = startPointerDragSession({
      element: event.currentTarget,
      event,
      threshold: kDragThreshold,
      documentClass: GRABBING_CLASS,
      suppressClick: true,
      onStart: () => {
        if (reorderable) {
          reorder = new SlidingReorder({
            items: items.slice(segment.start, segment.end),
            from: from - segment.start,
            axis,
            pointer: axis === "x" ? event.clientX : event.clientY
          });
        }
        this._dragging = tab;
      },
      onMove: (clientX, clientY) => {
        this._detaching = detachable &&
          list !== null &&
          detachesFrom(list.getBoundingClientRect(), clientX, clientY, orientation);
        if (reorder === null) {
          return;
        }
        if (this._detaching) {
          reorder.rest();
          current = null;

          return;
        }

        current = resolveDropIndex({
          position: axis === "x" ? clientX : clientY,
          candidates: reorder.candidates,
          current
        });
        reorder.preview(current, clientX, clientY);
      },
      onFinish: (settlement, started, finishEvent) => {
        this.#session = null;
        const detached = this._detaching && settlement === "commit";
        this._detaching = false;
        if (detached && finishEvent !== null) {
          emitContainerEvent(
            this,
            "jolly-tab-detach",
            {
              value: tab.value,
              screenX: finishEvent.screenX,
              screenY: finishEvent.screenY
            }
          );
        }
        if (reorder === null) {
          if (started) {
            this._dragging = null;
          }

          return;
        }

        const index = settlement === "commit" && current !== null ?
          strip.dropTarget(from, current) :
          null;
        void reorder.settle(() => {
          if (index !== null) {
            emitContainerEvent(
              this,
              "jolly-tab-reorder",
              {
                value: tab.value,
                index
              }
            );
          }
        }).then((owned) => {
          if (owned) {
            this._dragging = null;
          }
        });
      }
    });
  };

  #onSelect = (
    event: MouseEvent
  ) => {
    this.#selectIndex(tabIndex(event.currentTarget), true);
  };

  #onMouseDown = (
    event: MouseEvent
  ) => {
    if (event.button === 1 && this.#closableIndex(event) !== -1) {
      event.preventDefault();
    }
  };

  #onAuxClick = (
    event: MouseEvent
  ) => {
    if (event.button !== 1) {
      return;
    }

    const index = this.#closableIndex(event);
    if (index !== -1) {
      event.preventDefault();
      this.#requestClose(index);
    }
  };

  #onContextMenu = (
    event: MouseEvent
  ) => {
    const tab = this._tabs[tabIndex(event.currentTarget)];
    if (tab === undefined || !(event.currentTarget instanceof HTMLElement)) {
      return;
    }

    event.preventDefault();
    const fromPointer = event.button === 2;
    const rect = event.currentTarget.getBoundingClientRect();
    emitContainerEvent(
      this,
      "jolly-tab-context-request",
      {
        value: tab.value,
        x: fromPointer ? event.clientX : rect.left,
        y: fromPointer ? event.clientY : rect.bottom
      }
    );
  };

  #onCloseClick = (
    event: MouseEvent
  ) => {
    event.stopPropagation();
    const index = this.#closableIndex(event);
    if (index !== -1) {
      this.#requestClose(index);
    }
  };

  #onActionClick = (
    event: MouseEvent
  ) => {
    event.stopPropagation();
    const tab = this._tabs[tabIndex(event.currentTarget)];
    if (tab !== undefined && tab.action !== "") {
      emitContainerEvent(
        this,
        "jolly-tab-action",
        { value: tab.value }
      );
    }
  };

  #onDoubleClick = (
    event: MouseEvent
  ) => {
    if (isButtonElement(event.currentTarget)) {
      event.currentTarget.blur();
    }
    this.#requestEdit(event.currentTarget);
  };

  #requestEdit(
    target: EventTarget | null
  ): void {
    const tab = this._tabs[tabIndex(target)];
    if (tab !== undefined) {
      emitContainerEvent(
        this,
        "jolly-tab-edit",
        { value: tab.value }
      );
    }
  }

  #closableIndex(
    event: MouseEvent
  ): number {
    const index = tabIndex(event.currentTarget);
    const tab = this._tabs[index];

    return tab !== undefined && tab.closable && !tab.disabled ? index : -1;
  }

  #requestClose(
    index: number
  ): void {
    emitContainerEvent(
      this,
      "jolly-tab-close",
      { value: this._tabs[index].value }
    );
  }

  #onKeyDown = (
    event: KeyboardEvent
  ) => {
    if (event.key === "F2") {
      event.preventDefault();
      this.#requestEdit(event.target);

      return;
    }

    const current = this._tabs.findIndex(
      (tab) => tab.value === this.value
    );
    const next = this.#strip().navigate(
      event.key,
      current,
      this.orientation
    );
    if (next === -1) {
      return;
    }

    event.preventDefault();
    this.#selectIndex(next, true);
    this.#roving.focus(next);
  };

  #selectIndex(
    index: number,
    userChange: boolean
  ): void {
    const tab = this._tabs[index];
    if (tab === undefined || tab.disabled) {
      return;
    }

    this.value = tab.value;
    if (userChange) {
      emitContainerEvent(
        this,
        "jolly-tab-change",
        { value: tab.value }
      );
    }
  }

  #buttonId(
    index: number
  ): string {
    return `${this.id || this.#generatedId}-tab-${index}`;
  }

  #panelId(
    index: number
  ): string {
    return `${this.id || this.#generatedId}-panel-${index}`;
  }
}

function tabParts(
  selected: boolean,
  dragging: boolean,
  detaching: boolean,
  detached: boolean
): string {
  const parts = ["tab"];
  if (selected) {
    parts.push("tab-selected");
  }
  if (dragging) {
    parts.push("tab-dragging");
  }
  if (detaching) {
    parts.push("tab-detaching");
  }
  if (detached) {
    parts.push("tab-detached");
  }

  return parts.join(" ");
}

function tabIndex(
  target: EventTarget | null
): number {
  return isButtonElement(target) ? Number(target.dataset.index) : -1;
}

function tabTitle(
  tab: Tab,
  line: boolean
): string | typeof nothing {
  if (line) {
    return nothing;
  }

  return tab.tooltip || (tab.iconOnly ? tab.label : nothing);
}

function lineTip(
  tab: Tab
): TemplateResult {
  const detail = tab.tooltip === "" ?
    nothing :
    html`<span class="tip-detail">${tab.tooltip}</span>`;

  return html`
    <span class="tip" part="tip" aria-hidden="true">
      <span class="tip-label">${tab.label}</span>${detail}
    </span>
  `;
}

function tabMarker(
  tab: Tab
): TemplateResult | typeof nothing {
  if (tab.status === "failed") {
    return kFailedMarker;
  }

  return tab.modified ? kModifiedMarker : nothing;
}

function iconMarkers(
  tab: Tab
): TemplateResult {
  return html`${tab.modified ? kModifiedMarker : nothing}${iconCorner(tab)}`;
}

function iconCorner(
  tab: Tab
): TemplateResult | typeof nothing {
  if (tab.status === "failed") {
    return kFailedCorner;
  }

  return tab.detached ? kDetachedCorner : nothing;
}

function tabDescription(
  tab: Tab
): string | typeof nothing {
  const descriptions = [
    kStatusDescriptions[tab.status],
    tab.modified ? kModifiedDescription : null,
    tab.detached ? kDetachedDescription : null
  ].filter((description) => description !== null);

  return descriptions.length === 0 ? nothing : descriptions.join(", ");
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-tabs": Tabs;
  }
}
