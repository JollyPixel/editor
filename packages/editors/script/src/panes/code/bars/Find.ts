// Import Third-party Dependencies
import {
  html,
  nothing,
  type ReactiveControllerHost,
  type TemplateResult
} from "lit";
import { styleMap } from "lit/directives/style-map.js";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import { replaceRange } from "../../../text/EditingKeys.ts";
import type { LineRange } from "../../../text/LineRange.ts";
import { ScriptCaret } from "../../../text/ScriptCaret.ts";
import {
  TextSearch,
  type TextMatch
} from "../../../text/TextSearch.ts";
import type { CodeLayout } from "../CodeViewport.ts";
import type { ScriptField } from "../ScriptField.ts";

export interface FindSources {
  field: Pick<ScriptField, "lines" | "caret" | "readOnly" | "place" | "apply">;
  revealCaret(): void;
  focusInput(): void;
  dismiss(): void;
}

export interface FindRenderOptions {
  replacing: boolean;
}

export class Find {
  #host: ReactiveControllerHost;
  #sources: FindSources;
  #search = TextSearch.EMPTY;
  #replacement = "";

  constructor(
    host: ReactiveControllerHost,
    sources: FindSources
  ) {
    this.#host = host;
    this.#sources = sources;
  }

  get blank(): boolean {
    return this.#search.text === "";
  }

  adoptSelection(): void {
    const { lines, caret } = this.#sources.field;
    const selected = caret === null ?
      "" :
      lines.text.slice(caret.start, caret.end);
    if (selected !== "" && !selected.includes("\n")) {
      this.#search = this.#search.with({ text: selected });
    }
  }

  step(
    direction: 1 | -1
  ): void {
    const { caret } = this.#sources.field;
    const matches = this.#matches;
    if (caret === null || matches.length === 0) {
      return;
    }

    const match = direction === 1 ?
      matches.find(({ start }) => start >= caret.end) ?? matches[0] :
      matches.findLast(({ end }) => end <= caret.start) ?? matches[matches.length - 1];
    this.#select(match);
  }

  replace(): void {
    const { field } = this.#sources;
    const current = this.#matches[this.#current];
    if (current === undefined) {
      this.step(1);

      return;
    }

    const { start, end } = current;
    if (field.apply(replaceRange(field.lines, start, end, this.#replacement))) {
      this.step(1);
      this.#keepFocus();
    }
  }

  replaceAll(): void {
    const { field } = this.#sources;
    const { caret } = field;
    if (caret === null || this.#matches.length === 0) {
      return;
    }

    const edit = this.#search.replaceAll(field.lines.text, this.#replacement);
    field.apply({
      edit,
      caret: ScriptCaret.collapsed(edit.mapPosition(caret.head))
    });
    this.#keepFocus();
  }

  renderMatches(
    { lines, top }: CodeLayout,
    visible: LineRange
  ): TemplateResult[] {
    if (visible.empty) {
      return [];
    }

    const current = this.#matches[this.#current];
    const from = lines.lineStart(visible.first);
    const to = lines.lineEnd(visible.last);

    return this.#matches
      .filter(({ start, end }) => end >= from && start <= to)
      .map((match) => {
        const start = lines.position(match.start);
        const column = lines.visualColumn(start);
        const width = lines.visualColumn(lines.position(match.end)) - column;

        return html`
          <div
            class="match ${match === current ? "current" : ""}"
            style=${styleMap({
              top: top(start.line),
              left: `${column}ch`,
              width: `${width}ch`
            })}
          ></div>
        `;
      });
  }

  render(
    { replacing }: FindRenderOptions
  ): TemplateResult {
    const { text, matchCase, wholeWord } = this.#search;
    const empty = this.#matches.length === 0;

    return html`
      <div class="bar-row">
        <input
          type="text"
          name="find"
          autocomplete="off"
          spellcheck="false"
          placeholder="Find"
          aria-label="Find"
          .value=${text}
          @input=${(event: InputEvent) => this.#look({
            text: (event.target as HTMLInputElement).value
          })}
        >
        <jolly-button
          label="Match case"
          title="Match case"
          .pressed=${matchCase}
          @click=${() => this.#look({ matchCase: !matchCase })}
        >Aa</jolly-button>
        <jolly-button
          label="Whole word"
          title="Whole word"
          .pressed=${wholeWord}
          @click=${() => this.#look({ wholeWord: !wholeWord })}
        >ab</jolly-button>
        <span class="bar-status" role="status">${this.#status}</span>
        <jolly-button
          label="Previous match"
          title="Previous match"
          ?disabled=${empty}
          @click=${() => this.step(-1)}
        >↑</jolly-button>
        <jolly-button
          label="Next match"
          title="Next match"
          ?disabled=${empty}
          @click=${() => this.step(1)}
        >↓</jolly-button>
        <jolly-button
          icon="close"
          icon-only
          label="Close"
          title="Close"
          @click=${() => this.#sources.dismiss()}
        ></jolly-button>
      </div>
      ${replacing && !this.#sources.field.readOnly ?
        html`
          <div class="bar-row">
            <input
              type="text"
              name="replacement"
              autocomplete="off"
              spellcheck="false"
              placeholder="Replace"
              aria-label="Replace with"
              .value=${this.#replacement}
              @input=${(event: InputEvent) => {
                this.#replacement = (event.target as HTMLInputElement).value;
              }}
            >
            <jolly-button
              ?disabled=${empty}
              @click=${() => this.replace()}
            >Replace</jolly-button>
            <jolly-button
              ?disabled=${empty}
              @click=${() => this.replaceAll()}
            >All</jolly-button>
          </div>
        ` :
        nothing}
    `;
  }

  get #matches(): readonly TextMatch[] {
    return this.#search.matchesIn(this.#sources.field.lines.text);
  }

  get #current(): number {
    const { caret } = this.#sources.field;

    return caret === null ?
      -1 :
      this.#matches.findIndex(({ start, end }) => start === caret.start && end === caret.end);
  }

  get #status(): string {
    const count = this.#matches.length;
    if (count === 0) {
      return this.blank ? "" : "No results";
    }
    const current = this.#current;

    return current === -1 ? `${count} found` : `${current + 1} of ${count}`;
  }

  #look(
    options: Parameters<TextSearch["with"]>[0]
  ): void {
    this.#search = this.#search.with(options);
    this.#host.requestUpdate();
    const { caret } = this.#sources.field;
    const matches = this.#matches;
    if (caret !== null && matches.length > 0) {
      this.#select(matches.find(({ start }) => start >= caret.start) ?? matches[0]);
    }
  }

  #select(
    match: TextMatch
  ): void {
    this.#sources.field.place(new ScriptCaret(match.start, match.end));
    this.#sources.revealCaret();
    this.#host.requestUpdate();
  }

  #keepFocus(): void {
    if (this.#matches.length === 0) {
      this.#sources.focusInput();
    }
  }
}
