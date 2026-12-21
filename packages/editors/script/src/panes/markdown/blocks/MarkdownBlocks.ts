// Import Third-party Dependencies
import {
  marked,
  type Links,
  type Token
} from "marked";

// Import Internal Dependencies
import {
  isHeld,
  type Block,
  type ShownBlock
} from "./Block.ts";
import { BlockReuse } from "./BlockReuse.ts";
import {
  BlockSequence,
  type PlacedBlock
} from "./BlockSequence.ts";
import { BLOCK_TOKENS } from "./blockTags.ts";
import { createDraft } from "./emptyLines.ts";
import { Island } from "./Island.ts";
import { MarkdownEdit } from "./MarkdownEdit.ts";
import { MarkdownRenderer } from "./MarkdownRenderer.ts";
import { leavesElementsOpen } from "./rawHtml.ts";
import {
  readBlock,
  type ArticleBlock
} from "./readBlock.ts";
import { topmostElement } from "./topmostElement.ts";
import { TouchedElements } from "./TouchedElements.ts";

export interface MarkdownBlocksOptions {
  editable: boolean;
}

export class MarkdownBlocks {
  #article: HTMLElement;
  #editable: boolean;
  #touched: TouchedElements;
  #sequence = new BlockSequence();
  #blockwise = true;
  #markdown = "";
  #links: Links = {};

  constructor(
    article: HTMLElement,
    options: MarkdownBlocksOptions
  ) {
    this.#article = article;
    this.#editable = options.editable;
    this.#touched = new TouchedElements(article);
  }

  get markdown(): string {
    return this.#markdown;
  }

  get blockwise(): boolean {
    return this.#blockwise;
  }

  get placed(): PlacedBlock[] {
    return this.#sequence.placed;
  }

  get links(): Links {
    return { ...this.#links };
  }

  render(
    markdown: string
  ): void {
    this.#place(markdown, this.#sequence.surviving(MarkdownEdit.between(this.#markdown, markdown)));
  }

  settle(): void {
    this.#place(this.#markdown, this.#sequence.placed.filter(({ block }) => !isHeld(block)));
  }

  absorb(): MarkdownEdit {
    const previous = this.#markdown;
    this.#readArticle();

    return MarkdownEdit.between(previous, this.#markdown);
  }

  holding(
    node: Node
  ): ArticleBlock | null {
    const element = topmostElement(this.#article, node);

    return element === null ? null : readBlock(element);
  }

  dispose(): void {
    this.#touched.dispose();
  }

  #readArticle(): void {
    const last = this.#article.lastElementChild;
    if (!(last instanceof HTMLElement) || !readBlock(last).flows) {
      this.#article.append(createDraft());
    }

    this.#sequence = this.#sequence.rewrite(
      Array.from(this.#article.children).filter((element) => element instanceof HTMLElement),
      (element, known) => {
        if (known !== undefined && !isHeld(known) && !this.#touched.has(element)) {
          return known;
        }
        const content = readBlock(element);

        return {
          raw: content.markdown(known?.raw),
          content
        };
      }
    );
    this.#markdown = this.#sequence.markdown;
    this.#touched.forget();
  }

  #place(
    markdown: string,
    survivors: readonly PlacedBlock[]
  ): void {
    const tokens = marked.lexer(markdown);
    const sameLinks = JSON.stringify(tokens.links) === JSON.stringify(this.#links);
    this.#markdown = markdown;
    this.#links = tokens.links;
    this.#blockwise = !tokens.some(leavesElementsOpen);
    if (this.#blockwise) {
      const reusable = ({ content }: ShownBlock) => sameLinks && !this.#touched.has(content.element);
      const plan = new BlockReuse({
        kept: survivors.filter(({ block }) => isHeld(block) || reusable(block)),
        candidates: this.#sequence.shown.filter(reusable)
      }).plan(markdown, tokens);
      const rendered = MarkdownRenderer.blocks(
        plan.filter((entry) => "token" in entry).map((entry) => entry.token),
        tokens.links
      ).values();
      this.#sequence = new BlockSequence(plan.map((entry) => {
        if (!("token" in entry)) {
          return entry;
        }

        return this.#adopt(entry.token, entry.raw, rendered.next().value);
      }));
      this.#arrange();
      if (this.#editable) {
        this.#readArticle();
      }
    }
    else {
      this.#sequence = new BlockSequence();
      this.#article.replaceChildren(MarkdownRenderer.page(tokens));
    }
    this.#touched.forget();
  }

  #arrange(): void {
    const elements = this.#sequence.shown.map(({ content }) => content.element);
    const placed = new Set<Node>(elements);
    for (const node of Array.from(this.#article.childNodes)) {
      if (!placed.has(node)) {
        node.remove();
      }
    }
    let cursor = this.#article.firstChild;
    for (const element of elements) {
      if (element === cursor) {
        cursor = cursor.nextSibling;
      }
      else {
        this.#article.insertBefore(element, cursor);
      }
    }
  }

  #adopt(
    token: Token,
    raw: string,
    wrapper: Element | undefined
  ): Block {
    const element = wrapper?.firstElementChild ?? null;
    if (wrapper === undefined || (element === null && (wrapper.textContent ?? "").trim() === "")) {
      return {
        kind: "hidden",
        raw
      };
    }

    const alone = element instanceof HTMLElement && Array.from(wrapper.childNodes).every(
      (node) => node === element || (node.textContent ?? "").trim() === ""
    );
    const written = alone &&
      BLOCK_TOKENS.get(element.tagName) === token.type &&
      readBlock(element).writable;
    const content = readBlock(written ? element : Island.wrap(wrapper.childNodes));
    if (this.#editable) {
      content.enableEditing(raw);
    }

    return {
      raw,
      content
    };
  }
}
