// Import Internal Dependencies
import type { ArticleSelection } from "./ArticleSelection.ts";
import { Island } from "./Island.ts";

export class IslandSelection {
  #selection: ArticleSelection;
  #island: Island | null = null;

  constructor(
    selection: ArticleSelection
  ) {
    this.#selection = selection;
  }

  get current(): Island | null {
    return this.#island?.element.isConnected === true ? this.#island : null;
  }

  select(
    island: Island
  ): void {
    this.release();
    this.#island = island;
    island.element.classList.add("selected");
    const around = document.createRange();
    around.selectNode(island.element);
    this.#selection.select(around);
  }

  release(): void {
    this.#island?.element.classList.remove("selected");
    this.#island = null;
  }
}
