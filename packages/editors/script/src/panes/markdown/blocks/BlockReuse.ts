// Import Third-party Dependencies
import {
  marked,
  type Token,
  type TokensList
} from "marked";

// Import Internal Dependencies
import {
  isHeld,
  type Block,
  type ShownBlock
} from "./Block.ts";
import type { PlacedBlock } from "./BlockSequence.ts";
import { BLOCK_TOKENS } from "./blockTags.ts";

export interface BlockSource {
  readonly token: Token;
  readonly raw: string;
}

export interface BlockReuseOptions {
  kept: Iterable<PlacedBlock>;
  candidates: Iterable<ShownBlock>;
}

// CONSTANTS
const kTrailingLines = /\n+$/;

export class BlockReuse {
  #held: PlacedBlock[] = [];
  #placed = new Map<number, ShownBlock>();
  #moved: ShownBlock[];

  constructor(
    options: BlockReuseOptions
  ) {
    const kept = new Set<ShownBlock>();
    for (const placed of options.kept) {
      kept.add(placed.block);
      if (isHeld(placed.block)) {
        this.#held.push(placed);
      }
      else {
        this.#placed.set(placed.at, placed.block);
      }
    }
    this.#moved = Array.from(options.candidates)
      .filter((block) => !kept.has(block) && !isHeld(block));
  }

  plan(
    markdown: string,
    tokens: TokensList
  ): (Block | BlockSource)[] {
    if (this.#held.length === 0) {
      return this.#match(tokens, 0);
    }

    const planned: (Block | BlockSource)[] = [];
    let from = 0;
    for (const { at, block } of this.#held) {
      planned.push(...this.#match(BlockReuse.#lex(markdown.slice(from, at), tokens.links), from), block);
      from = at + block.raw.length;
    }
    planned.push(...this.#match(BlockReuse.#lex(markdown.slice(from), tokens.links), from));

    return planned;
  }

  #match(
    tokens: readonly Token[],
    from: number
  ): (Block | BlockSource)[] {
    const planned: (Block | BlockSource)[] = [];
    let at = from;
    for (const token of tokens) {
      const space = token.type === "space" ? token.raw : kTrailingLines.exec(token.raw)?.[0] ?? "";
      const raw = token.raw.slice(0, token.raw.length - space.length);
      if (raw !== "") {
        planned.push(this.#reused(at, token, raw) ?? {
          token,
          raw
        });
      }
      if (space !== "") {
        planned.push({
          kind: "space",
          raw: space
        });
      }
      at += token.raw.length;
    }

    return planned;
  }

  #reused(
    at: number,
    token: Token,
    raw: string
  ): ShownBlock | null {
    const placed = this.#placed.get(at);
    if (placed !== undefined) {
      return BlockReuse.#renders(placed, token, raw) ? placed : null;
    }

    const index = this.#moved.findIndex((block) => BlockReuse.#renders(block, token, raw));
    if (index === -1) {
      return null;
    }
    const moved = this.#moved[index];
    this.#moved.splice(0, index + 1);

    return moved;
  }

  static #renders(
    block: ShownBlock,
    token: Token,
    raw: string
  ): boolean {
    return block.raw === raw &&
      (block.content.kind === "island" || BLOCK_TOKENS.get(block.content.element.tagName) === token.type);
  }

  static #lex(
    markdown: string,
    links: TokensList["links"]
  ): TokensList {
    const lexer = new marked.Lexer();
    Object.assign(lexer.tokens.links, links);

    return lexer.lex(markdown);
  }
}
