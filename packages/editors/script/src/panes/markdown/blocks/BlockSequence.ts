// Import Internal Dependencies
import {
  isShown,
  type Block,
  type HiddenBlock,
  type ShownBlock
} from "./Block.ts";
import type { MarkdownEdit } from "./MarkdownEdit.ts";

export interface PlacedBlock {
  readonly at: number;
  readonly block: ShownBlock;
}

export type BlockWriter = (
  element: HTMLElement,
  known: ShownBlock | undefined
) => ShownBlock;

// CONSTANTS
const kSeparator: HiddenBlock = {
  kind: "space",
  raw: "\n\n"
};

export class BlockSequence {
  #blocks: readonly Block[];

  constructor(
    blocks: readonly Block[] = []
  ) {
    this.#blocks = blocks;
  }

  get markdown(): string {
    return this.#blocks.map((block) => block.raw).join("");
  }

  get shown(): ShownBlock[] {
    return this.#blocks.filter(isShown);
  }

  get placed(): PlacedBlock[] {
    const placed: PlacedBlock[] = [];
    let at = 0;
    for (const block of this.#blocks) {
      if (isShown(block)) {
        placed.push({
          at,
          block
        });
      }
      at += block.raw.length;
    }

    return placed;
  }

  surviving(
    edit: MarkdownEdit
  ): PlacedBlock[] {
    return this.placed.flatMap(({ at, block }) => {
      if (at + block.raw.length <= edit.at) {
        return [{ at, block }];
      }

      return at < edit.end ?
        [] :
        [{
          at: at + edit.inserted.length - edit.deleted.length,
          block
        }];
    });
  }

  rewrite(
    elements: Iterable<HTMLElement>,
    write: BlockWriter
  ): BlockSequence {
    const indexes = new Map(this.#blocks.flatMap(
      (block, index) => (isShown(block) ? [[block.content.element, { block, index }] as const] : [])
    ));
    const next: Block[] = [];
    let seen = -1;
    let follows = false;
    let followsFresh = false;
    for (const element of elements) {
      const found = indexes.get(element);
      const known = found !== undefined && found.index > seen ? found : undefined;
      const block = write(element, known?.block);
      if (block.raw === "") {
        next.push(block);
        continue;
      }

      const fresh = known === undefined || known.block.raw === "";
      const between = this.#blocks.slice(seen + 1, known?.index ?? seen + 1);
      if (fresh || followsFresh || BlockSequence.#lostBlock(between)) {
        const comments = BlockSequence.#comments(between, follows);
        next.push(...comments);
        if (follows || comments.length > 0) {
          next.push(kSeparator);
        }
      }
      else {
        next.push(...between.filter((passed) => !isShown(passed)));
      }
      next.push(block);
      seen = known?.index ?? seen;
      follows = true;
      followsFresh = fresh;
    }

    const rest = this.#blocks.slice(seen + 1);
    if (followsFresh || BlockSequence.#lostBlock(rest)) {
      const last = rest.at(-1);
      next.push(...BlockSequence.#comments(rest, follows));
      if (last !== undefined && !isShown(last) && last.kind === "space") {
        next.push(last);
      }
    }
    else {
      next.push(...rest.filter((passed) => !isShown(passed)));
    }

    return new BlockSequence(next);
  }

  static #lostBlock(
    between: readonly Block[]
  ): boolean {
    return between.some((block) => isShown(block) && block.raw !== "");
  }

  static #comments(
    between: readonly Block[],
    follows: boolean
  ): HiddenBlock[] {
    const comments: HiddenBlock[] = [];
    for (const block of between) {
      if (isShown(block) || block.kind === "space") {
        continue;
      }
      if (follows || comments.length > 0) {
        comments.push(kSeparator);
      }
      comments.push(block);
    }

    return comments;
  }
}
