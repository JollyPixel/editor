// Import Third-party Dependencies
import {
  marked,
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
import { BLOCK_TOKENS } from "./editing/blockTags.ts";
import { CodeBlock } from "./editing/CodeBlock.ts";
import {
  createDraft,
  fillEmptyLines
} from "./editing/emptyLines.ts";
import { Island } from "./editing/Island.ts";
import { MarkdownEdit } from "./editing/MarkdownEdit.ts";
import { MarkdownWriter } from "./editing/MarkdownWriter.ts";
import { MarkdownRenderer } from "./MarkdownRenderer.ts";
import { leavesElementsOpen } from "./rawHtml.ts";

export interface MarkdownBlocksOptions {
  editable: boolean;
}

export class MarkdownBlocks {
  #article: HTMLElement;
  #editable: boolean;
  #sequence = new BlockSequence();
  #blockwise = true;
  #markdown = "";
  #links = "{}";
  #touched = new Set<HTMLElement>();
  #observer = new MutationObserver((records) => this.#note(records));

  constructor(
    article: HTMLElement,
    options: MarkdownBlocksOptions
  ) {
    this.#article = article;
    this.#editable = options.editable;
    if (options.editable) {
      this.#observer.observe(article, {
        characterData: true,
        childList: true,
        subtree: true
      });
    }
  }

  get markdown(): string {
    return this.#markdown;
  }

  get blockwise(): boolean {
    return this.#blockwise;
  }

  render(
    markdown: string
  ): void {
    this.#note(this.#observer.takeRecords());
    this.#place(markdown, this.#sequence.surviving(MarkdownEdit.between(this.#markdown, markdown)));
  }

  settle(): void {
    this.#note(this.#observer.takeRecords());
    this.#place(this.#markdown, this.#sequence.placed.filter(({ block }) => !isHeld(block)));
  }

  absorb(): MarkdownEdit {
    this.#note(this.#observer.takeRecords());
    const previous = this.#markdown;
    this.#sequence = this.#sequence.rewrite(
      Array.from(this.#article.children).filter((element) => element instanceof HTMLElement),
      (element, known) => (
        known !== undefined && !this.#touched.has(element) ? known : MarkdownBlocks.#write(element, known)
      )
    );
    this.#markdown = this.#sequence.markdown;
    this.#touched.clear();

    return MarkdownEdit.between(previous, this.#markdown);
  }

  touch(
    node: Node
  ): void {
    const element = this.holding(node);
    if (element !== null) {
      this.#touched.add(element);
    }
  }

  holding(
    node: Node
  ): HTMLElement | null {
    let current: Node | null = node;
    while (current !== null && current.parentNode !== this.#article) {
      current = current.parentNode;
    }

    return current instanceof HTMLElement ? current : null;
  }

  pad(): void {
    const last = this.#article.lastElementChild;
    if (last === null || CodeBlock.holds(last) || Island.holds(last)) {
      this.#article.append(createDraft());
    }
  }

  dispose(): void {
    this.#observer.disconnect();
  }

  #place(
    markdown: string,
    survivors: readonly PlacedBlock[]
  ): void {
    const tokens = marked.lexer(markdown);
    const links = JSON.stringify(tokens.links);
    const reusable = links === this.#links;
    this.#markdown = markdown;
    this.#links = links;
    this.#blockwise = !tokens.some(leavesElementsOpen);
    if (this.#blockwise) {
      const plan = new BlockReuse({
        kept: reusable ? survivors.filter(({ block }) => !this.#touched.has(block.element)) : [],
        candidates: reusable ? this.#sequence.shown.filter((block) => !this.#touched.has(block.element)) : []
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
        this.pad();
        this.absorb();
      }
    }
    else {
      this.#sequence = new BlockSequence();
      this.#article.replaceChildren(MarkdownRenderer.page(tokens));
    }
    this.#observer.takeRecords();
    this.#touched.clear();
  }

  #arrange(): void {
    const elements = this.#sequence.shown.map(({ element }) => element);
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
      (CodeBlock.holds(element) || MarkdownWriter.canWrite(element));
    if (!written) {
      const island = Island.wrap(wrapper.childNodes);
      if (this.#editable) {
        new Island(island).enableEditing(raw);
      }

      return {
        kind: "island",
        raw,
        element: island
      };
    }

    if (this.#editable) {
      if (CodeBlock.holds(element)) {
        const info = "lang" in token && typeof token.lang === "string" ? token.lang : "";
        new CodeBlock(element).enableEditing(info);
      }
      else {
        fillEmptyLines(element);
      }
    }

    return {
      kind: "text",
      raw,
      element
    };
  }

  #note(
    records: readonly MutationRecord[]
  ): void {
    for (const { target } of records) {
      this.touch(target);
    }
  }

  static #write(
    element: HTMLElement,
    known: ShownBlock | undefined
  ): ShownBlock {
    if (Island.holds(element)) {
      return {
        kind: "island",
        raw: new Island(element).source,
        element
      };
    }

    const raw = MarkdownWriter.block(element, known?.raw);

    return raw === "" ?
      {
        kind: "draft",
        raw,
        element
      } :
      {
        kind: "text",
        raw,
        element
      };
  }
}
