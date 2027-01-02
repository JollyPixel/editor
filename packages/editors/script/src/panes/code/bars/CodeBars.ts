// Import Third-party Dependencies
import {
  html,
  nothing,
  type ReactiveControllerHost,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import type { LineRange } from "../../../text/LineRange.ts";
import type { LinePosition } from "../../../text/TextLines.ts";
import type { CodeLayout } from "../CodeViewport.ts";
import {
  Find,
  type FindSources
} from "./Find.ts";

export type CodeBar = "find" | "replace" | "line";

export interface CodeBarsSources extends Pick<FindSources, "field" | "revealCaret"> {
  input(): HTMLInputElement | null;
  revealPosition(position: LinePosition): void;
  focusCode(): void;
}

// CONSTANTS
const kPosition = /^\s*(\d+)(?:\s*[:,]\s*(\d+))?\s*$/;

export class CodeBars {
  #host: ReactiveControllerHost;
  #sources: CodeBarsSources;
  #find: Find;
  #opened: CodeBar | null = null;

  constructor(
    host: ReactiveControllerHost,
    sources: CodeBarsSources
  ) {
    this.#host = host;
    this.#sources = sources;
    this.#find = new Find(host, {
      field: sources.field,
      revealCaret: () => sources.revealCaret(),
      focusInput: () => sources.input()?.focus(),
      dismiss: () => this.#dismiss()
    });
  }

  open(
    bar: CodeBar
  ): void {
    if (bar !== "line") {
      this.#find.adoptSelection();
    }
    this.#opened = bar;
    this.#host.requestUpdate();
    void this.#host.updateComplete.then(() => {
      const input = this.#sources.input();
      input?.focus();
      input?.select();
    });
  }

  close(): boolean {
    if (this.#opened === null) {
      return false;
    }
    this.#opened = null;
    this.#host.requestUpdate();

    return true;
  }

  step(
    direction: 1 | -1
  ): void {
    if (this.#find.blank) {
      this.open("find");
    }
    else {
      this.#find.step(direction);
    }
  }

  renderMatches(
    layout: CodeLayout,
    visible: LineRange
  ): TemplateResult[] {
    return this.#opened === "find" || this.#opened === "replace" ?
      this.#find.renderMatches(layout, visible) :
      [];
  }

  render(): TemplateResult | typeof nothing {
    switch (this.#opened) {
      case null:
        return nothing;
      case "line":
        return html`
          <div class="bar narrow" role="group" aria-label="Go to line" @keydown=${this.#onKeyDown}>
            <div class="bar-row">
              <input
                type="text"
                name="line"
                inputmode="numeric"
                autocomplete="off"
                placeholder="Line, or line:column"
                aria-label=${`Line, from 1 to ${this.#sources.field.lines.count}`}
              >
            </div>
          </div>
        `;
      default:
        return html`
          <div class="bar" role="search" aria-label="Find in the code" @keydown=${this.#onKeyDown}>
            ${this.#find.render({ replacing: this.#opened === "replace" })}
          </div>
        `;
    }
  }

  #goTo(
    text: string
  ): void {
    const [, line, column = "1"] = kPosition.exec(text) ?? [];
    if (line !== undefined) {
      this.close();
      this.#sources.revealPosition({
        line: Number(line) - 1,
        column: Number(column) - 1
      });
    }
  }

  #dismiss(): void {
    this.close();
    this.#sources.focusCode();
  }

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      this.#dismiss();
    }
    else if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (this.#opened === "line") {
        this.#goTo(event.target.value);
      }
      else if (event.target.name === "replacement") {
        this.#find.replace();
      }
      else {
        this.#find.step(event.shiftKey ? -1 : 1);
      }
    }
  };
}
