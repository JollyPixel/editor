// Import Third-party Dependencies
import {
  Lexer,
  type Links,
  type Tokens
} from "marked";

interface AlignedCharacter {
  readonly start: number | null;
  readonly end: number;
}

// CONSTANTS
const kHidden = "\0";
const kAnyCharacter = "\u0001";
const kEntity = /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);/gi;
const kWrittenTokens = new Set(["text", "codespan", "escape", "code", "br"]);

export class SourceAlignment {
  static between(
    raw: string,
    visible: string,
    links: Links
  ): SourceAlignment {
    const lexer = new Lexer();
    Object.assign(lexer.tokens.links, links);
    const written = Array.from(raw, () => kHidden);
    SourceAlignment.#uncover(raw, lexer.lex(raw), 0, written);

    return new SourceAlignment(written.join(""), visible);
  }

  #characters: AlignedCharacter[] = [];
  #from: number;
  #length: number;

  constructor(
    written: string,
    visible: string
  ) {
    const first = written.search(/[^\0]/);
    this.#from = first === -1 ? written.length : first;
    this.#length = written.length;
    let cursor = 0;
    for (let index = 0; index < visible.length; index++) {
      const found = SourceAlignment.#find(written, visible[index], cursor);
      cursor = found === -1 ? cursor : found + 1;
      this.#characters.push({
        start: found === -1 ? null : found,
        end: cursor
      });
    }
  }

  sourceAt(
    visible: number
  ): number {
    const before = visible > 0 ?
      this.#characters.at(Math.min(visible, this.#characters.length) - 1) :
      undefined;
    if (before !== undefined && before.start !== null) {
      return before.end;
    }

    const next = this.#characters.slice(Math.max(visible, 0)).find(({ start }) => start !== null);

    return next?.start ?? before?.end ?? this.#from;
  }

  visibleAt(
    source: number
  ): number {
    const clamped = Math.min(Math.max(source, 0), this.#length);
    const after = this.#characters.findIndex(({ end }) => end > clamped);

    return after === -1 ? this.#characters.length : after;
  }

  static #find(
    written: string,
    character: string,
    cursor: number
  ): number {
    for (let index = cursor; index < written.length; index++) {
      const candidate = written[index];
      if (candidate === character || candidate === kAnyCharacter) {
        return index;
      }
      if (candidate !== kHidden && candidate.trim() !== "") {
        return -1;
      }
    }

    return -1;
  }

  static #uncover(
    raw: string,
    tokens: readonly Tokens.Generic[],
    from: number,
    written: string[]
  ): number {
    let cursor = from;
    for (const token of tokens) {
      const found = raw.indexOf(token.raw, cursor);
      const start = found === -1 ? cursor : found;
      const children = "items" in token ? token.items : token.tokens;
      if (children !== undefined && token.type !== "image") {
        cursor = SourceAlignment.#uncover(raw, children, start, written);
      }
      else if (kWrittenTokens.has(token.type)) {
        cursor = SourceAlignment.#uncoverText(raw, token, start, written);
      }
      cursor = found === -1 ? cursor : found + token.raw.length;
    }

    return cursor;
  }

  static #uncoverText(
    raw: string,
    token: Tokens.Generic,
    from: number,
    written: string[]
  ): number {
    const text = "text" in token && token.type !== "text" ? token.text : token.raw;
    const shown = token.type === "text" ?
      text.replace(kEntity, (entity) => kHidden.repeat(entity.length - 1) + kAnyCharacter) :
      text;
    let cursor = from;
    let offset = 0;
    for (const part of raw.includes(text, from) ? [text] : text.split("\n")) {
      const at = raw.indexOf(part, cursor);
      if (at !== -1) {
        for (let index = 0; index < part.length; index++) {
          written[at + index] = shown[offset + index];
        }
        cursor = at + part.length;
      }
      offset += part.length + 1;
    }

    return cursor;
  }
}
