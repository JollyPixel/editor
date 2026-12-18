// Import Third-party Dependencies
import {
  css,
  html,
  nothing,
  type LitElement,
  type TemplateResult
} from "lit";
import {
  PopoverController,
  type PopoverControllerOptions
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { EDITOR_TOOLBAR_POPOVER_GAP } from "./toolbarViewStyles.ts";

// CONSTANTS
const kPopoverId = "toolbar-popover";

export const toolbarPopoverStyles = css`
  .trigger {
    display: inline-flex;
    box-sizing: border-box;
    align-items: center;
    gap: var(--jolly-space-1, 4px);
    min-width: 0;
    max-width: 100%;
    height: var(
      --jolly-editor-toolbar-control-height,
      var(--jolly-row-height, 20px)
    );
    padding: 0 var(--jolly-space-1, 4px);
    border: 0;
    border-radius: var(--jolly-radius-sm, 4px);
    background: transparent;
    color: inherit;
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
  }

  .trigger:hover,
  .trigger[aria-expanded="true"] {
    background: var(--jolly-control-bg-hover, #2a313d);
  }

  .trigger:focus-visible {
    outline: 2px solid var(--jolly-focus-ring, #4f7cff);
    outline-offset: -2px;
  }

  .trigger:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .popover {
    --jolly-field-inset-start: 0px;
    --jolly-field-label-gap: 0px;

    position: fixed;
    inset: auto;
    box-sizing: border-box;
    width: 300px;
    max-height: min(420px, 70vh);
    margin: 0;
    padding: var(--jolly-space-1, 4px);
    border: none;
    border-radius: var(--jolly-radius-md, 6px);
    background: var(--jolly-surface-raised, Canvas);
    box-shadow: var(--jolly-shadow-overlay);
    color: var(--jolly-text, CanvasText);
    font: inherit;
  }

  .popover:popover-open {
    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-1, 4px);
  }

  .muted {
    color: var(--jolly-text-muted, #9aa3b0);
  }
`;

export type ToolbarPopoverOptions = Pick<
  PopoverControllerOptions,
  | "openOnHover"
  | "closeOnHoverLeave"
  | "placeAgainst"
  | "onOpen"
  | "onPin"
>;

export interface ToolbarPopoverTrigger {
  title: string;
  content: TemplateResult;
  tool?: string;
  iconOnly?: boolean;
  active?: boolean;
  disabled?: boolean;
}

export class ToolbarPopover {
  readonly #popup: PopoverController;

  constructor(
    host: LitElement,
    options: ToolbarPopoverOptions = {}
  ) {
    this.#popup = new PopoverController(host, {
      gap: EDITOR_TOOLBAR_POPOVER_GAP,
      ...options,
      anchor: () => host.renderRoot.querySelector<HTMLElement>(".trigger"),
      popover: () => host.renderRoot.querySelector<HTMLElement>(".popover")
    });
  }

  renderTrigger(
    trigger: ToolbarPopoverTrigger
  ): TemplateResult {
    const {
      title,
      content,
      tool,
      iconOnly = false,
      active = false,
      disabled = false
    } = trigger;

    return html`
      <button
        class="trigger"
        type="button"
        data-tool=${tool ?? nothing}
        popovertarget=${kPopoverId}
        title=${title}
        aria-label=${iconOnly ? title : nothing}
        aria-haspopup="dialog"
        aria-expanded=${this.#popup.open}
        ?data-active=${active}
        ?disabled=${disabled}
        @pointerenter=${this.#popup.onPointerEnter}
        @pointerleave=${this.#popup.onPointerLeave}
      >${content}</button>
    `;
  }

  renderPopover(
    label: string,
    content: TemplateResult,
    onKeyDown?: (event: KeyboardEvent) => void
  ): TemplateResult {
    return html`
      <div
        class="popover"
        id=${kPopoverId}
        popover
        role="dialog"
        aria-label=${label}
        @beforetoggle=${this.#popup.onBeforeToggle}
        @toggle=${this.#popup.onToggle}
        @pointerenter=${this.#popup.onPointerEnter}
        @pointerleave=${this.#popup.onPointerLeave}
        @keydown=${onKeyDown}
      >${content}</div>
    `;
  }

  close(): void {
    if (this.#popup.open) {
      this.#popup.hide();
    }
  }
}
