// Import Internal Dependencies
import type { MarkdownBlocks } from "../blocks/MarkdownBlocks.ts";
import type { ArticleSelection } from "./ArticleSelection.ts";
import { createDraft } from "../blocks/emptyLines.ts";
import { Island } from "../blocks/Island.ts";

export interface IslandSelectionOptions {
  blocks: Pick<MarkdownBlocks, "holding">;
  selection: ArticleSelection;
}

// CONSTANTS
const kMoveKeys = new Set([
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "End",
  "Escape",
  "Home",
  "PageDown",
  "PageUp"
]);

export class IslandSelection {
  #blocks: Pick<MarkdownBlocks, "holding">;
  #selection: ArticleSelection;
  #selected: Island | null = null;

  constructor(
    options: IslandSelectionOptions
  ) {
    this.#blocks = options.blocks;
    this.#selection = options.selection;
  }

  select(
    island: Island
  ): void {
    this.release();
    this.#selected = island;
    island.element.classList.add("selected");
    const around = document.createRange();
    around.selectNode(island.element);
    this.#selection.select(around);
  }

  release(): void {
    this.#selected?.element.classList.remove("selected");
    this.#selected = null;
  }

  clear(): boolean {
    const island = this.#current;
    if (island === null) {
      return false;
    }

    this.release();
    const draft = createDraft();
    island.element.replaceWith(draft);
    this.#selection.placeIn(draft);

    return true;
  }

  pointerDown(
    path: readonly EventTarget[]
  ): void {
    if (this.#selected !== null && !path.includes(this.#selected.element)) {
      this.release();
    }
  }

  click(
    target: EventTarget | undefined
  ): void {
    const block = target instanceof Node ? this.#blocks.holding(target) : null;
    if (block?.kind !== "island") {
      return;
    }

    if (Island.opensSource(target)) {
      this.#open(block);
    }
    else if (!block.open) {
      this.select(block);
    }
  }

  key(
    event: KeyboardEvent
  ): boolean {
    const command = event.ctrlKey || event.metaKey;
    if (kMoveKeys.has(event.key) || (command && event.key.toLowerCase() === "a")) {
      this.release();

      return false;
    }

    const island = this.#current;
    if (island === null) {
      return false;
    }
    switch (event.key) {
      case "Enter":
        this.#open(island);

        return true;
      case "Backspace":
      case "Delete":
        return this.clear();
      default:
        return false;
    }
  }

  get #current(): Island | null {
    return this.#selected?.element.isConnected === true ? this.#selected : null;
  }

  #open(
    island: Island
  ): void {
    this.release();
    island.openSource();
  }
}
