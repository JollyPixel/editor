// Import Internal Dependencies
import { CodeBlock } from "../blocks/CodeBlock.ts";
import { isBlock } from "../blocks/readBlock.ts";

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
      this.#scatteredCode().length > 0 ||
      Array.from(this.#article.childNodes).some((node) => !isBlock(node));
  }

  apply(): void {
    for (const element of this.#article.querySelectorAll(kForeignMarkup)) {
      element.replaceWith(...element.childNodes);
    }
    for (const code of this.#scatteredCode()) {
      code.gather();
    }

    let line: HTMLElement | null = null;
    for (const node of Array.from(this.#article.childNodes)) {
      if (isBlock(node)) {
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

  #scatteredCode(): CodeBlock[] {
    return Array.from(
      this.#article.querySelectorAll<HTMLElement>(":scope > pre"),
      (element) => new CodeBlock(element)
    ).filter((code) => code.scattered);
  }
}
