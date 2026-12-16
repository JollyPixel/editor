// Import Internal Dependencies
import { topmostElement } from "./topmostElement.ts";

// CONSTANTS
const kWrittenAttributes = ["data-info", "href"];

export class TouchedElements {
  #article: HTMLElement;
  #elements = new Set<HTMLElement>();
  #observer = new MutationObserver((records) => this.#note(records));

  constructor(
    article: HTMLElement
  ) {
    this.#article = article;
    this.#observer.observe(article, {
      attributeFilter: kWrittenAttributes,
      characterData: true,
      childList: true,
      subtree: true
    });
  }

  has(
    element: HTMLElement
  ): boolean {
    this.#note(this.#observer.takeRecords());

    return this.#elements.has(element);
  }

  forget(): void {
    this.#observer.takeRecords();
    this.#elements.clear();
  }

  dispose(): void {
    this.#observer.disconnect();
  }

  #note(
    records: readonly MutationRecord[]
  ): void {
    for (const { target } of records) {
      const element = topmostElement(this.#article, target);
      if (element !== null) {
        this.#elements.add(element);
      }
    }
  }
}
