// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";
import {
  KeyBindings,
  type KeyBindingSettings
} from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { ScriptAccessSource } from "../../access/ScriptAccess.ts";
import { CodeAppearance } from "../../appearance/CodeAppearance.ts";
import { CODE_APPEARANCE } from "../../appearance/codeStyles.ts";
import type {
  PeerCaret,
  ScriptCollaboration
} from "../../collaboration/ScriptCollaboration.ts";
import type { CodeAction } from "../../keybindings/codeActions.ts";
import { codeShortcuts } from "../../keybindings/codeShortcuts.ts";
import type { CodeAssist } from "../../language/CodeAssist.ts";
import { CodeDiagnostics } from "../../language/CodeDiagnostics.ts";
import type { CodeProblems } from "../../language/CodeProblems.ts";
import {
  CODE_PREFERENCES,
  type CodePreferences
} from "../../preferences.ts";
import { BAR_STYLES } from "./bars/barStyles.ts";
import { CodeBars } from "./bars/CodeBars.ts";
import {
  DECORATION_STYLES,
  renderAnnotations,
  renderBackdrop,
  type CodeView
} from "./codeDecorations.ts";
import {
  GUTTER_STYLES,
  renderGutter
} from "./codeGutter.ts";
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
import { commentPrefix } from "../../syntax/commentPrefix.ts";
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
    CODE_APPEARANCE,
    CODE_TOKEN_COLORS,
    DECORATION_STYLES,
    DIAGNOSTIC_STYLES,
    HOVER_STYLES,
    COMPLETION_STYLES,
    PEER_CARET_STYLES,
    BAR_STYLES,
    GUTTER_STYLES,
    css`
      :host {
        display: block;
        position: relative;
        min-height: 0;
        color: var(--code-foreground);
        background: var(--code-background);
        font-family: var(--code-font-family);
        font-size: var(--code-font-size);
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
        min-height: 100%;
      }

      .content {
        position: relative;
        flex: 1;
        margin-inline-start: 1.5ch;
      }

      .line {
        position: absolute;
        left: 0;
        height: var(--script-line-height);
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
  #preferences: CodePreferences = CODE_PREFERENCES.defaults;
  #language: ScriptLanguage = "plaintext";
  #shortcuts = new KeyBindings();
  #tabLeaves = false;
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
  }, new CodeAppearance(this.#preferences).lineHeight);
  #hoverHint = new HoverHint(this, {
    questions: () => this.#assist.questions,
    problems: () => this.#problems,
    lines: () => this.#field.lines,
    hover: () => this.#preferences.hover,
    pointAt: (x, y) => this.#viewport.pointAt(x, y)
  });
  #completions = new CompletionPopup(this, {
    questions: () => this.#assist.questions,
    field: this.#field,
    preferences: () => this.#preferences
  });
  #bars = new CodeBars(this, {
    field: this.#field,
    input: () => this.renderRoot.querySelector(".bar input"),
    revealCaret: () => this.#revealCaret(),
    revealPosition: (position) => this.revealPosition(position),
    focusCode: () => this.#textarea?.focus()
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

  get preferences(): CodePreferences {
    return this.#preferences;
  }

  set preferences(
    value: CodePreferences
  ) {
    this.#preferences = value;
    this.#viewport.lineHeight = new CodeAppearance(value).lineHeight;
    if (value.hover === "off") {
      this.#hoverHint.hide();
    }
    this.requestUpdate();
  }

  bindShortcuts(
    settings: KeyBindingSettings<CodeAction>
  ): () => void {
    const page = this.ownerDocument;
    page.addEventListener("keydown", this.#onPageKeyDown);
    const unbind = settings.bind(this.#shortcuts, codeShortcuts({
      commentPrefix: () => commentPrefix(this.#language),
      edit: (command) => this.#editLines(command),
      search: (run) => this.#searchCode(run),
      bars: this.#bars
    }), { repeat: true });

    return () => {
      unbind();
      page.removeEventListener("keydown", this.#onPageKeyDown);
    };
  }

  attach(
    options: ScriptCodeOptions
  ): () => void {
    this.#detach();
    const { document, collaboration, language, access } = options;
    this.#collaboration = collaboration;
    this.#language = language;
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
    const { lines, caret } = this.#field;
    const height = this.#viewport.height(lines);
    const width = this.#viewport.width(lines);
    const visible = this.#viewport.visible(lines.range);
    const layout: CodeLayout = {
      lines,
      top: (line) => this.#viewport.top(line)
    };
    const problems = this.#problems;
    const view: CodeView = {
      layout,
      visible,
      currentLine: caret === null ? null : lines.position(caret.head).line,
      preferences: this.#preferences,
      problems
    };

    return html`
      <div class="scroller" @scroll=${() => this.#onScroll()}>
        <div class="sizer" style=${styleMap({ height })}>
          ${this.#preferences.lineNumbers ? renderGutter(view) : nothing}
          <div class="content" style=${styleMap({ minWidth: width })}>
            <div aria-hidden="true">
              ${renderBackdrop(view)}
              ${this.#bars.renderMatches(layout, visible)}
              ${this.#carets.map((peer) => renderPeerSelection(layout, visible, peer))}
              ${visible.map((line) => renderSquiggles(layout, line, problems))}
              ${visible.map((line) => html`
                <div class="line" style=${styleMap({ top: layout.top(line) })}>${
                  this.#renderTokens(line)
                }</div>
              `)}
              ${renderAnnotations(view)}
              ${this.#carets.map((peer) => renderPeerCaret(layout, peer))}
            </div>
            ${this.#hoverHint.render(layout)}
            ${this.#completions.render(layout)}
            <textarea
              aria-label="Script source"
              aria-description="Press Escape then Tab to leave the code"
              spellcheck="false"
              autocapitalize="off"
              autocomplete="off"
              wrap="off"
              ?readonly=${this.#field.readOnly}
              @input=${(event: InputEvent) => this.#onInput(event)}
              @keydown=${(event: KeyboardEvent) => this.#onKeyDown(event)}
              @beforeinput=${(event: InputEvent) => this.#onBeforeInput(event)}
              @blur=${() => this.#endTyping()}
              @pointerdown=${() => this.#endTyping()}
              @pointermove=${(event: PointerEvent) => this.#trackHover(event)}
              @pointerleave=${() => this.#hoverHint.leave()}
            ></textarea>
            <span class="probe">0000000000</span>
          </div>
        </div>
      </div>
      ${this.#bars.render()}
    `;
  }

  get #textarea(): HTMLTextAreaElement | null {
    return this.renderRoot.querySelector("textarea");
  }

  get #problems(): CodeProblems {
    return this.#assist.diagnostics.showing(this.#preferences.problems);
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

    const command = this.#preferences.closePairs ? inputCommand(event) : null;
    if (command !== null && this.#field.press(command)) {
      event.preventDefault();
      this.#completions.input(event);
    }
  }

  #onKeyDown(
    event: KeyboardEvent
  ): void {
    this.#hoverHint.hide();
    if (event.key === "Tab" && this.#tabLeaves) {
      return;
    }
    this.#tabLeaves &&= event.key === "Shift";
    if (this.#completions.key(event)) {
      event.preventDefault();

      return;
    }
    if (this.#shortcuts.dispatch(event)) {
      return;
    }
    if (event.key === "Escape") {
      this.#tabLeaves = !this.#bars.close();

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

  readonly #onPageKeyDown = (
    event: KeyboardEvent
  ): void => {
    if (!event.defaultPrevented && this.shadowRoot?.activeElement !== this.#textarea) {
      this.#shortcuts.dispatch(event);
    }
  };

  #endTyping(): void {
    this.#tabLeaves = false;
    this.#completions.close();
  }

  #editLines(
    command: KeyCommand
  ): boolean {
    if (this.#field.readOnly || this.shadowRoot?.activeElement !== this.#textarea) {
      return false;
    }
    this.#completions.close();
    this.#field.press(command);

    return true;
  }

  #searchCode(
    run: () => void
  ): boolean {
    if (this.hidden) {
      return false;
    }
    this.#completions.close();
    run();

    return true;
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
