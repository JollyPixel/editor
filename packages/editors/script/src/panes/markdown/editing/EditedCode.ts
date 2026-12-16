// Import Internal Dependencies
import { CodeBlock } from "../blocks/CodeBlock.ts";
import type { MarkdownBlocks } from "../blocks/MarkdownBlocks.ts";
import type { ArticleTransaction } from "./ArticleTransaction.ts";

export interface EditedCodeOptions {
  blocks: Pick<MarkdownBlocks, "holding">;
  transaction: Pick<ArticleTransaction, "run">;
}

export class EditedCode {
  #blocks: EditedCodeOptions["blocks"];
  #transaction: EditedCodeOptions["transaction"];
  #edited = new Set<HTMLElement>();

  constructor(
    options: EditedCodeOptions
  ) {
    this.#blocks = options.blocks;
    this.#transaction = options.transaction;
  }

  note(
    node: Node
  ): void {
    const block = this.#blocks.holding(node);
    if (block?.kind === "code") {
      this.#edited.add(block.element);
    }
  }

  recolor(
    caret: Node | null
  ): void {
    const left = Array.from(this.#edited).filter((element) => !element.contains(caret));
    for (const element of left) {
      this.#edited.delete(element);
    }
    const shown = left.filter((element) => element.isConnected);
    if (shown.length > 0) {
      this.#transaction.run(() => shown.forEach((element) => new CodeBlock(element).recolor()));
    }
  }
}
