// Import Internal Dependencies
import type { MarkdownBlocks } from "../blocks/MarkdownBlocks.ts";
import { ArticleCleanup } from "./ArticleCleanup.ts";
import type { ArticleSelection } from "./ArticleSelection.ts";
import type { MarkdownEdit } from "../blocks/MarkdownEdit.ts";

export interface ArticleTransactionOptions {
  article: HTMLElement;
  blocks: Pick<MarkdownBlocks, "absorb">;
  selection: Pick<ArticleSelection, "keepThrough">;
  committed: (edit: MarkdownEdit) => void;
}

export class ArticleTransaction {
  #cleanup: ArticleCleanup;
  #blocks: ArticleTransactionOptions["blocks"];
  #selection: ArticleTransactionOptions["selection"];
  #committed: ArticleTransactionOptions["committed"];
  #running = false;
  #replacing = false;

  constructor(
    options: ArticleTransactionOptions
  ) {
    this.#cleanup = new ArticleCleanup(options.article);
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#committed = options.committed;
  }

  get replacing(): boolean {
    return this.#replacing;
  }

  run(
    change: () => void
  ): void {
    this.#running = true;
    try {
      change();
    }
    finally {
      this.#running = false;
    }
    this.commit();
  }

  commit(): void {
    if (this.#running) {
      return;
    }

    if (this.#cleanup.needed) {
      this.#selection.keepThrough(() => this.#cleanup.apply());
    }
    this.commitComposing();
  }

  commitComposing(): void {
    if (!this.#running) {
      this.#committed(this.#blocks.absorb());
    }
  }

  replace(
    change: () => void
  ): void {
    this.#replacing = true;
    try {
      this.#selection.keepThrough(change);
    }
    finally {
      this.#replacing = false;
    }
  }
}
