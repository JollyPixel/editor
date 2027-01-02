// Import Third-party Dependencies
import { TextEdit } from "@jolly-pixel/asset.script/client";

export interface TextSearchOptions {
  text: string;
  matchCase?: boolean;
  wholeWord?: boolean;
}

export interface TextMatch {
  readonly start: number;
  readonly end: number;
}

// CONSTANTS
const kSyntaxCharacter = /[\\^$.*+?()[\]{}|/]/g;
const kWordCharacter = "[\\p{ID_Continue}$]";
const kMaxSeparateChanges = 500;

export class TextSearch {
  static readonly EMPTY = new TextSearch({ text: "" });

  readonly text: string;
  readonly matchCase: boolean;
  readonly wholeWord: boolean;

  #pattern: RegExp;
  #source = "";
  #matches: readonly TextMatch[] = [];

  constructor(
    options: TextSearchOptions
  ) {
    const { text, matchCase = false, wholeWord = false } = options;

    this.text = text;
    this.matchCase = matchCase;
    this.wholeWord = wholeWord;
    const literal = text.replace(kSyntaxCharacter, "\\$&");
    this.#pattern = new RegExp(
      wholeWord ? `(?<!${kWordCharacter})${literal}(?!${kWordCharacter})` : literal,
      matchCase ? "gu" : "giu"
    );
  }

  with(
    options: Partial<TextSearchOptions>
  ): TextSearch {
    return new TextSearch({
      text: this.text,
      matchCase: this.matchCase,
      wholeWord: this.wholeWord,
      ...options
    });
  }

  matchesIn(
    source: string
  ): readonly TextMatch[] {
    if (this.text !== "" && source !== this.#source) {
      this.#source = source;
      this.#matches = Array.from(source.matchAll(this.#pattern), ({ index, 0: found }) => {
        return {
          start: index,
          end: index + found.length
        };
      });
    }

    return this.#matches;
  }

  replaceAll(
    source: string,
    replacement: string
  ): TextEdit {
    const matches = this.matchesIn(source);
    if (matches.length <= kMaxSeparateChanges) {
      return new TextEdit(matches.toReversed().flatMap(({ start, end }) => [
        { at: start, delete: source.slice(start, end) },
        { at: start, insert: replacement }
      ]));
    }

    const kept: string[] = [];
    let from = 0;
    for (const { start, end } of matches) {
      kept.push(source.slice(from, start));
      from = end;
    }
    kept.push(source.slice(from));

    return TextEdit.between(source, kept.join(replacement));
  }
}
