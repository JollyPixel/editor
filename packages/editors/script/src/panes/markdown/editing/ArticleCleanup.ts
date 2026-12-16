// Import Internal Dependencies
import { BLOCK_TOKENS } from "./blockTags.ts";
import { Island } from "./Island.ts";

// CONSTANTS
const kForeignMarkup = [
  "span[style]",
  "font",
  ...["a", "b", "strong", "i", "em", "s", "strike", "del", "u"].map((tag) => `pre ${tag}`)
].join(", ");

export class ArticleCleanup {
  #article: HTMLElement;

  constructor(
    article: HTMLElement
  ) {
    this.#article = article;
  }

  get needed(): boolean {
    return this.#article.querySelector(kForeignMarkup) !== null ||
      Array.from(this.#article.childNodes).some((node) => !ArticleCleanup.#isBlock(node));
  }

  apply(): void {
    for (const element of this.#article.querySelectorAll(kForeignMarkup)) {
      element.replaceWith(...element.childNodes);
    }

    let line: HTMLElement | null = null;
    for (const node of Array.from(this.#article.childNodes)) {
      if (ArticleCleanup.#isBlock(node)) {
        line = null;
      }
      else if (node instanceof Text && node.data.trim() === "") {
        node.remove();
      }
      else if (node instanceof HTMLDivElement) {
        const paragraph = document.createElement("p");
        node.replaceWith(paragraph);
        paragraph.append(...node.childNodes);
        line = null;
      }
      else if (line === null) {
        line = document.createElement("p");
        node.replaceWith(line);
        line.append(node);
      }
      else {
        line.append(node);
      }
    }
  }

  static #isBlock(
    node: Node
  ): boolean {
    return node instanceof HTMLElement && (BLOCK_TOKENS.has(node.tagName) || Island.holds(node));
  }
}
