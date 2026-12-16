// Import Internal Dependencies
import {
  LINE_TAGS,
  LIST_TAGS
} from "./blockTags.ts";
import { CodeBlock } from "./CodeBlock.ts";
import { fillEmptyLines } from "./emptyLines.ts";
import { Island } from "./Island.ts";
import type { MarkdownBlockType } from "./MarkdownFormat.ts";

interface BlockTags {
  readonly line: string;
  readonly group?: string;
}

// CONSTANTS
const kTags: Readonly<Record<MarkdownBlockType, BlockTags>> = {
  paragraph: { line: "p" },
  "heading-1": { line: "h1" },
  "heading-2": { line: "h2" },
  "heading-3": { line: "h3" },
  quote: { line: "p", group: "blockquote" },
  "bullet-list": { line: "li", group: "ul" },
  "ordered-list": { line: "li", group: "ol" }
};

export class BlockRetype {
  #tags: BlockTags;
  #items: ReadonlySet<Element>;
  #group: HTMLElement | null = null;

  constructor(
    type: MarkdownBlockType,
    items: Iterable<Element> = []
  ) {
    this.#tags = kTags[type];
    this.#items = new Set(items);
  }

  apply(
    elements: Iterable<HTMLElement>
  ): void {
    for (const element of elements) {
      if (CodeBlock.holds(element) || Island.holds(element)) {
        this.#group = null;
      }
      else if (!LIST_TAGS.has(element.tagName)) {
        element.replaceWith(...this.#grouped(this.#lines(element)));
      }
      else if (this.#tags.line === "li") {
        element.replaceWith(...this.#grouped(Array.from(element.children)));
      }
      else {
        element.replaceWith(...this.#takeItems(element));
      }
    }
  }

  #takeItems(
    list: HTMLElement
  ): Element[] {
    const start = Number(list.getAttribute("start") ?? 1);
    const blocks: Element[] = [];
    let kept: Element | null = null;
    for (const [index, item] of Array.from(list.children).entries()) {
      if (this.#items.has(item)) {
        kept = null;
        blocks.push(...this.#grouped(this.#lines(item)));
        continue;
      }
      if (kept === null) {
        this.#group = null;
        kept = document.createElement(list.tagName);
        if (list.tagName === "OL") {
          kept.setAttribute("start", String(start + index));
        }
        blocks.push(kept);
      }
      kept.append(item);
    }

    return blocks;
  }

  #grouped(
    lines: readonly Element[]
  ): readonly Element[] {
    if (this.#tags.group === undefined) {
      return lines;
    }
    if (this.#group !== null) {
      this.#group.append(...lines);

      return [];
    }
    this.#group = document.createElement(this.#tags.group);
    this.#group.append(...lines);

    return [this.#group];
  }

  #lines(
    element: Element
  ): Element[] {
    return BlockRetype.#takeLines(element)
      .flatMap((nodes) => (this.#tags.line === "li" ? BlockRetype.#splitAtBreaks(nodes) : [nodes]))
      .map((nodes) => {
        const line = document.createElement(this.#tags.line);
        line.append(...nodes);
        if (line instanceof HTMLHeadingElement) {
          for (const lineBreak of line.querySelectorAll("br")) {
            lineBreak.replaceWith(...lineBreak.nextSibling === null ? [] : [" "]);
          }
        }
        fillEmptyLines(line);

        return line;
      });
  }

  static #takeLines(
    element: Element
  ): Node[][] {
    const own: Node[] = [];
    const nested: Node[][] = [];
    for (const node of element.childNodes) {
      if (!(node instanceof Element)) {
        own.push(node);
      }
      else if (LINE_TAGS.has(node.tagName) || LIST_TAGS.has(node.tagName) || node.tagName === "BLOCKQUOTE") {
        nested.push(...BlockRetype.#takeLines(node));
      }
      else if (node.tagName !== "INPUT") {
        own.push(node);
      }
    }
    const blank = own.every((node) => (
      node instanceof Element ? node.tagName === "BR" : (node.textContent ?? "").trim() === ""
    ));

    return blank && nested.length > 0 ? nested : [own, ...nested];
  }

  static #splitAtBreaks(
    nodes: readonly Node[]
  ): Node[][] {
    const pieces: Node[][] = [[]];
    for (const node of nodes) {
      if (node instanceof HTMLBRElement) {
        pieces.push([]);
      }
      else {
        pieces.at(-1)?.push(node);
      }
    }
    const filled = pieces.filter((piece) => piece.length > 0);

    return filled.length === 0 ? [[]] : filled;
  }
}
