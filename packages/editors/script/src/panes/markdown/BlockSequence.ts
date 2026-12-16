// Import Internal Dependencies
import {
  isShown,
  type Block,
  type HiddenBlock,
  type ShownBlock
} from "./Block.ts";
import type { MarkdownEdit } from "./editing/MarkdownEdit.ts";

export interface PlacedBlock {
  readonly at: number;
  readonly block: ShownBlock;
}

export type BlockWriter = (
  element: HTMLElement,
  known: ShownBlock | undefined
) => ShownBlock;

interface Gap {
  readonly between: readonly Block[];
  readonly fresh: boolean;
  readonly follows: boolean;
  readonly precedes: boolean;
}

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
      (block, index) => (isShown(block) ? [[block.element, { block, index }] as const] : [])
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
      next.push(
        ...BlockSequence.#gap({
          between: this.#blocks.slice(seen + 1, known?.index ?? seen + 1),
          fresh: fresh || followsFresh,
          follows,
          precedes: true
        }),
        block
      );
      seen = known?.index ?? seen;
      follows = true;
      followsFresh = fresh;
    }
    next.push(...BlockSequence.#gap({
      between: this.#blocks.slice(seen + 1),
      fresh: followsFresh,
      follows,
      precedes: false
    }));

    return new BlockSequence(next);
  }

  static #gap(
    gap: Gap
  ): HiddenBlock[] {
    const { between, fresh, follows, precedes } = gap;
    const hidden = between.filter((block) => !isShown(block));
    if (!fresh && between.every((block) => !isShown(block) || block.raw === "")) {
      return hidden;
    }

    const blocks = follows ? [kSeparator] : [];
    for (const block of hidden) {
      if (block.kind === "hidden") {
        blocks.push(block, kSeparator);
      }
    }
    if (!precedes) {
      blocks.pop();
      const last = between.at(-1);
      if (last?.kind === "space") {
        blocks.push(last);
      }
    }

    return blocks;
  }
}
