// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import {
  property,
  query
} from "lit/decorators.js";
import { EDITOR_TOOLBAR_VIEW_STYLES } from "@jolly-pixel/editor.host/ui";
import type {
  ContextMenu,
  ContextMenuItem,
  IconName
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  PLAIN_FORMAT,
  type InlineFormat,
  type MarkdownBlockType,
  type MarkdownContainer,
  type MarkdownFormat,
  type MarkdownTextStyle
} from "./MarkdownFormat.ts";
import "./markdownIcons.ts";

export interface MarkdownToolbarActions {
  format(format: InlineFormat): void;
  retype(type: MarkdownBlockType): void;
  openLink(): void;
}

interface ToolButton {
  readonly icon: IconName;
  readonly label: string;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly run: (actions: MarkdownToolbarActions) => void;
}

// CONSTANTS
const kStyleLabels: Readonly<Record<MarkdownTextStyle, string>> = {
  paragraph: "Paragraph",
  "heading-1": "Heading 1",
  "heading-2": "Heading 2",
  "heading-3": "Heading 3",
  "heading-4": "Heading 4",
  "heading-5": "Heading 5",
  "heading-6": "Heading 6",
  code: "Code block"
};
const kStyles = ["paragraph", "heading-1", "heading-2", "heading-3"] as const;
const kInline: ReadonlyMap<InlineFormat, string> = new Map([
  ["bold", "Bold (Ctrl+B)"],
  ["italic", "Italic (Ctrl+I)"],
  ["strike", "Strikethrough"],
  ["code", "Inline code"]
]);
const kContainers: ReadonlyMap<MarkdownContainer, string> = new Map([
  ["bullet-list", "Bulleted list"],
  ["ordered-list", "Numbered list"],
  ["quote", "Quote"]
]);

export class MarkdownToolbar extends LitElement {
  static override styles = [
    EDITOR_TOOLBAR_VIEW_STYLES,
    css`
      :host {
        --jolly-control-height: 28px;
        --jolly-icon-button-size: 32px;
        --jolly-icon-size: 16px;

        display: flex;
        flex-wrap: wrap;
        align-items: center;
        row-gap: var(--jolly-space-1);
      }

      :host([hidden]) {
        display: none;
      }

      .style {
        width: 15ch;
        font-size: 13px;
      }

      .style jolly-icon {
        --jolly-icon-size: 12px;

        margin-inline-start: auto;
        rotate: 90deg;
      }
    `
  ];

  @property({ attribute: false })
  declare actions: MarkdownToolbarActions | null;

  @property({ attribute: false })
  declare format: MarkdownFormat;

  @property({ type: Boolean })
  declare disabled: boolean;

  @query("jolly-context-menu")
  declare _menu: ContextMenu;

  constructor() {
    super();
    this.actions = null;
    this.format = PLAIN_FORMAT;
    this.disabled = false;
    this.addEventListener("mousedown", (event) => event.preventDefault());
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.setAttribute("role", "toolbar");
    this.setAttribute("aria-label", "Formatting");
  }

  override render(): TemplateResult {
    const { format } = this;
    const locked = this.disabled || format.style === "code";

    return html`
      <jolly-button
        class="style"
        title="Text style"
        aria-haspopup="menu"
        ?disabled=${locked}
        @click=${this.#openStyles}
        @pointerenter=${(event: PointerEvent) => this._menu.onTriggerPointerEnter(event)}
        @pointerleave=${(event: PointerEvent) => this._menu.onTriggerPointerLeave(event)}
      >${kStyleLabels[format.style]}<jolly-icon name="chevron"></jolly-icon></jolly-button>
      <jolly-context-menu
        label="Text style"
        align="start"
        hover
        .items=${this.#styles(format)}
        @jolly-context-action=${this.#chooseStyle}
      ></jolly-context-menu>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Text">
        ${Array.from(kInline, ([name, label]) => this.#button({
          icon: `markdown-${name}`,
          label,
          active: format.inline.has(name),
          disabled: locked || (name === "bold" && format.style !== "paragraph"),
          run: (actions) => actions.format(name)
        }))}
        ${this.#button({
          icon: "markdown-link",
          label: "Link (Ctrl+Shift+K)",
          active: format.inline.has("link"),
          disabled: locked,
          run: (actions) => actions.openLink()
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Block">
        ${Array.from(kContainers, ([type, label]) => this.#button({
          icon: `markdown-${type}`,
          label,
          active: format.container === type,
          disabled: locked,
          run: (actions) => actions.retype(type)
        }))}
      </div>
    `;
  }

  #button(
    button: ToolButton
  ): TemplateResult {
    return html`
      <jolly-button
        icon=${button.icon}
        icon-only
        label=${button.label}
        title=${button.label}
        ?disabled=${button.disabled}
        .pressed=${button.active ? true : undefined}
        @click=${() => {
          if (this.actions !== null && !button.disabled) {
            button.run(this.actions);
          }
        }}
      ></jolly-button>
    `;
  }

  #styles(
    format: MarkdownFormat
  ): ContextMenuItem[] {
    return kStyles.map((style) => {
      return {
        id: style,
        label: kStyleLabels[style],
        checked: format.style === style
      };
    });
  }

  readonly #openStyles = (
    event: MouseEvent
  ): void => {
    this._menu.onTriggerClick(event);
  };

  readonly #chooseStyle = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    const style = kStyles.find((candidate) => candidate === event.detail.id);
    if (style !== undefined && style !== this.format.style) {
      this.actions?.retype(style);
    }
  };
}

customElements.define("jolly-markdown-toolbar", MarkdownToolbar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-markdown-toolbar": MarkdownToolbar;
  }
}
