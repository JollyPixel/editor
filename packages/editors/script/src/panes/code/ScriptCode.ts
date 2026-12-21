// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type PropertyValues,
  type TemplateResult
} from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import type { ScriptAccessSource } from "../../access/ScriptAccess.ts";
import type {
  PeerCaret,
  ScriptCollaboration
} from "../../collaboration/ScriptCollaboration.ts";
import type { CodeAssist } from "../../language/CodeAssist.ts";
import { CodeDiagnostics } from "../../language/CodeDiagnostics.ts";
import {
  DIAGNOSTIC_STYLES,
  renderSquiggles
} from "./codeSquiggles.ts";
import {
  COMPLETION_STYLES,
  CompletionPopup
} from "./CompletionPopup.ts";
import {
  HOVER_STYLES,
  HoverHint
} from "./HoverHint.ts";
import {
  deleteBackward,
  insertIndent,
  insertNewline,
  removeIndent,
  typeCharacter,
  type KeyCommand
} from "../../text/EditingKeys.ts";
import {
  inputHistoryStep,
  keyHistoryStep
} from "../../text/historyStep.ts";
import { ScriptCaret } from "../../text/ScriptCaret.ts";
import type { LinePosition } from "../../text/TextLines.ts";
import {
  CODE_TOKEN_COLORS,
  tokenSpan
} from "../../syntax/tokens.ts";
import {
  CodeViewport,
  type CodeLayout,
  type CodeScroll
} from "./CodeViewport.ts";
import {
  PEER_CARET_STYLES,
  renderPeerCaret,
  renderPeerSelection
} from "./peerCarets.ts";
import { ScriptField } from "./ScriptField.ts";
import { CodeTokens } from "../../syntax/CodeTokens.ts";
import type { ScriptLanguage } from "../../syntax/highlight.ts";

export interface ScriptCodeOptions {
  document: ScriptDocument;
  collaboration: ScriptCollaboration;
  language: ScriptLanguage;
  access: ScriptAccessSource;
}

type ScriptCodeAssist = Pick<CodeAssist, "questions" | "diagnostics">;

// CONSTANTS
export const CODE_SCROLL_EVENT = "code-scroll";
const kNoAssist: ScriptCodeAssist = {
  questions: {
    diagnostics: () => Promise.resolve([]),
    completions: () => Promise.resolve([]),
    quickInfo: () => Promise.resolve(null)
  },
  diagnostics: new CodeDiagnostics()
};

export class ScriptCode extends LitElement {
  static override styles = [
    CODE_TOKEN_COLORS,
    DIAGNOSTIC_STYLES,
    HOVER_STYLES,
    COMPLETION_STYLES,
    PEER_CARET_STYLES,
    css`
      :host {
        display: block;
        position: relative;
        min-height: 0;
        color: var(--code-foreground);
        background: var(--jolly-surface-sunken);
        font-family: ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace;
        font-size: 13px;
        line-height: var(--script-line-height);
        tab-size: 2;
      }

      .scroller {
        position: absolute;
        inset: 0;
        overflow: auto;
        padding-block-start: var(--script-padding-top);
      }

      .sizer {
        display: flex;
        min-width: 100%;
      }

      .gutter {
        position: sticky;
        left: 0;
        z-index: 2;
        flex: none;
        width: 6ch;
        color: var(--jolly-text-muted);
        background: var(--jolly-surface-sunken);
        text-align: end;
        user-select: none;
      }

      .content {
        position: relative;
        flex: 1;
        margin-inline-start: 1.5ch;
      }

      .number,
      .line {
        position: absolute;
        height: var(--script-line-height);
      }

      .number {
        right: 1ch;
      }

      .number.current {
        color: var(--jolly-text);
      }

      .line {
        left: 0;
        white-space: pre;
      }

      textarea {
        position: absolute;
        inset: 0;
        z-index: 1;
        width: 100%;
        height: 100%;
        padding: 0;
        border: none;
        outline: none;
        overflow: hidden;
        resize: none;
        color: transparent;
        background: transparent;
        caret-color: var(--jolly-text);
        font: inherit;
        line-height: inherit;
        white-space: pre;
        tab-size: inherit;
      }

      textarea::selection {
        background: color-mix(in srgb, var(--jolly-accent-500) 35%, transparent);
      }

      .probe {
        position: absolute;
        visibility: hidden;
        white-space: pre;
      }
    `
  ];

  #collaboration: ScriptCollaboration | null = null;
  #tokens = new CodeTokens(() => this.requestUpdate());
  #carets: readonly PeerCaret[] = [];
  #scroll: CodeScroll = {
    line: 0,
    column: 0
  };
  #release: Array<() => void> = [];
  #assist = kNoAssist;
  #field = new ScriptField({
    textarea: () => this.#textarea,
    scroller: () => this.renderRoot.querySelector(".scroller")
  });
  #viewport = new CodeViewport(this, {
    scroller: () => this.renderRoot.querySelector(".scroller"),
    gutter: () => this.renderRoot.querySelector(".gutter"),
    probe: () => this.renderRoot.querySelector(".probe")
  });
  #hoverHint = new HoverHint(this, {
    questions: () => this.#assist.questions,
    diagnostics: () => this.#assist.diagnostics,
    lines: () => this.#field.lines,
    pointAt: (x, y) => this.#viewport.pointAt(x, y)
  });
  #completions = new CompletionPopup(this, {
    questions: () => this.#assist.questions,
    field: this.#field
  });

  #onAssistChange = (): void => {
    this.requestUpdate();
  };

  #onSelectionChange = (): void => {
    const textarea = this.#textarea;
    if (textarea === null || this.shadowRoot?.activeElement !== textarea) {
      return;
    }

    this.#collaboration?.publish(ScriptCaret.from(textarea));
    this.requestUpdate();
  };

  constructor() {
    super();
    this.#field.on("textChange", (origin) => {
      this.#tokens.read(this.#field.lines);
      this.#hoverHint.hide();
      if (origin !== "input") {
        this.#completions.refresh();
      }
      this.requestUpdate();
    });
    this.#field.on("formatChange", () => this.requestUpdate());
    this.#field.on("rightsChange", () => {
      this.#completions.refresh();
      this.requestUpdate();
    });
    this.#field.on("edited", () => this.#revealCaret());
  }

  attach(
    options: ScriptCodeOptions
  ): () => void {
    this.#detach();
    const { document, collaboration, language, access } = options;
    this.#collaboration = collaboration;
    const release = this.#field.attach({
      document,
      access
    });
    this.#tokens.reset(this.#field.lines, language);
    this.#carets = collaboration.carets;
    const page = this.ownerDocument;
    page.addEventListener("selectionchange", this.#onSelectionChange);
    this.#release = [
      release,
      collaboration.subscribe("caretsChange", (carets) => {
        this.#carets = carets;
        this.requestUpdate();
      }),
      () => page.removeEventListener("selectionchange", this.#onSelectionChange)
    ];
    this.requestUpdate();

    return () => this.#detach();
  }

  focusEditor(): void {
    this.#textarea?.focus();
    this.#revealCaret();
  }

  showPeer(
    clientId: string
  ): void {
    const shown = this.#carets.find(({ peer }) => peer.clientId === clientId);
    if (shown === undefined) {
      this.focusEditor();

      return;
    }

    this.#textarea?.focus();
    void this.updateComplete.then(() => {
      const { lines } = this.#field;
      this.#viewport.reveal(lines.position(shown.caret.head), lines);
    });
  }

  get codeScroll(): CodeScroll {
    return this.#scroll;
  }

  adoptScroll(
    scroll: CodeScroll
  ): void {
    void this.updateComplete.then(() => {
      this.#viewport.scroll = scroll;
      this.#readScroll();
    });
  }

  revealPosition(
    position: LinePosition
  ): void {
    this.#field.place(ScriptCaret.collapsed(this.#field.lines.clampedOffset(position)));
    this.focusEditor();
  }

  assist(
    assist: CodeAssist
  ): () => void {
    this.#unassist();
    this.#assist = assist;
    assist.diagnostics.on("change", this.#onAssistChange);
    this.requestUpdate();

    return () => this.#unassist();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#detach();
  }

  protected override firstUpdated(
    _changed: PropertyValues
  ): void {
    this.#field.place(ScriptCaret.collapsed(0));
  }

  override willUpdate(): void {
    this.style.tabSize = String(this.#field.lines.format.tabWidth);
  }

  override render(): TemplateResult {
    const height = this.#viewport.height(this.#field.lines);
    const width = this.#viewport.width(this.#field.lines);
    const visible = this.#viewport.visible(this.#field.lines.range);
    const current = this.#textarea === null ?
      -1 :
      this.#field.lines.position(this.#textarea.selectionStart).line;
    const layout = this.#layout;
    const { diagnostics } = this.#assist;

    return html`
      <div class="scroller" @scroll=${() => this.#onScroll()}>
        <div class="sizer" style=${styleMap({ height })}>
          <div class="gutter" aria-hidden="true">
            ${visible.map((line) => html`
              <div
                class="number ${line === current ? "current" : ""} ${this.#severity(line)}"
                style=${styleMap({ top: this.#viewport.top(line) })}
              >${line + 1}</div>
            `)}
          </div>
          <div class="content" style=${styleMap({ minWidth: width })}>
            <div aria-hidden="true">
              ${this.#carets.map((caret) => renderPeerSelection(layout, visible, caret))}
              ${visible.map((line) => renderSquiggles(layout, line, diagnostics))}
              ${visible.map((line) => html`
                <div class="line" style=${styleMap({ top: this.#viewport.top(line) })}>${
                  this.#renderTokens(line)
                }</div>
              `)}
              ${this.#carets.map((caret) => renderPeerCaret(layout, caret))}
            </div>
            ${this.#hoverHint.render(layout)}
            ${this.#completions.render(layout)}
            <textarea
              aria-label="Script source"
              spellcheck="false"
              autocapitalize="off"
              autocomplete="off"
              wrap="off"
              ?readonly=${this.#field.readOnly}
              @input=${(event: InputEvent) => this.#onInput(event)}
              @keydown=${(event: KeyboardEvent) => this.#onKeyDown(event)}
              @beforeinput=${(event: InputEvent) => this.#onBeforeInput(event)}
              @blur=${() => this.#completions.close()}
              @pointerdown=${() => this.#completions.close()}
              @pointermove=${(event: PointerEvent) => this.#trackHover(event)}
              @pointerleave=${() => this.#hoverHint.leave()}
            ></textarea>
            <span class="probe">0000000000</span>
          </div>
        </div>
      </div>
    `;
  }

  get #textarea(): HTMLTextAreaElement | null {
    return this.renderRoot.querySelector("textarea");
  }

  get #layout(): CodeLayout {
    return {
      lines: this.#field.lines,
      top: (line) => this.#viewport.top(line)
    };
  }

  #renderTokens(
    line: number
  ): TemplateResult {
    return html`${(this.#tokens.line(line)?.tokens ?? []).map(tokenSpan)}`;
  }

  #onInput(
    event: InputEvent
  ): void {
    if (this.#field.input()) {
      this.#completions.input(event);
    }
  }

  #trackHover(
    event: PointerEvent
  ): void {
    const textarea = this.#textarea;
    if (textarea !== null) {
      this.#hoverHint.track(event, textarea.getBoundingClientRect());
    }
  }

  #onScroll(): void {
    this.#viewport.schedule();
    this.#hoverHint.hide();
    this.#readScroll();
  }

  #readScroll(): void {
    const { line, column } = this.#viewport.scroll;
    if (line === this.#scroll.line && column === this.#scroll.column) {
      return;
    }

    this.#scroll = {
      line,
      column
    };
    this.dispatchEvent(new Event(CODE_SCROLL_EVENT));
  }

  #severity(
    line: number
  ): string {
    return this.#assist.diagnostics.lineSeverity(this.#field.lines, line) ?? "";
  }

  #unassist(): void {
    this.#assist.diagnostics.off("change", this.#onAssistChange);
    this.#assist = kNoAssist;
    this.#hoverHint.hide();
    this.#completions.close();
    this.requestUpdate();
  }

  #onBeforeInput(
    event: InputEvent
  ): void {
    const step = inputHistoryStep(event);
    if (step !== null) {
      event.preventDefault();
      this.#field.travel(step);

      return;
    }

    const command = inputCommand(event);
    if (command !== null && this.#field.press(command)) {
      event.preventDefault();
      this.#completions.input(event);
    }
  }

  #onKeyDown(
    event: KeyboardEvent
  ): void {
    this.#hoverHint.hide();
    if (this.#completions.key(event)) {
      event.preventDefault();

      return;
    }

    const modifier = event.ctrlKey || event.metaKey;
    const step = keyHistoryStep(event);
    if (step !== null) {
      event.preventDefault();
      this.#field.travel(step);
    }
    else if (event.key === "Tab" && !modifier && !event.altKey) {
      event.preventDefault();
      this.#field.press(event.shiftKey ? removeIndent : insertIndent);
    }
    else if (event.key === "Enter" && !modifier && !event.altKey && !event.isComposing) {
      event.preventDefault();
      this.#field.press(insertNewline);
    }
  }

  #revealCaret(): void {
    void this.updateComplete.then(() => {
      const { caret, lines } = this.#field;
      if (caret !== null) {
        this.#viewport.reveal(lines.position(caret.head), lines);
      }
    });
  }

  #detach(): void {
    this.#unassist();
    this.#tokens.dispose();
    for (const release of this.#release.splice(0)) {
      release();
    }
    this.#collaboration = null;
  }
}

function inputCommand(
  event: InputEvent
): KeyCommand | null {
  const { inputType, data } = event;
  if (event.isComposing) {
    return null;
  }
  if (inputType === "insertText" && data !== null) {
    return (lines, caret) => typeCharacter(lines, caret, data);
  }

  return inputType === "deleteContentBackward" ? deleteBackward : null;
}

customElements.define("jolly-script-code", ScriptCode);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-script-code": ScriptCode;
  }
}
