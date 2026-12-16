// Import Third-party Dependencies
import DOMPurify from "dompurify";
import {
  marked,
  type Token,
  type TokensList
} from "marked";

// Import Internal Dependencies
import { changedSpan } from "../../text/changedSpan.ts";
import { MarkdownSpan } from "./editing/MarkdownSpan.ts";
import { highlightFences } from "./highlightFences.ts";
import { leavesElementsOpen } from "./rawHtml.ts";

export interface BlockPin {
  readonly element: HTMLElement;
  readonly span: MarkdownSpan;
}

export interface LocatedBlock {
  readonly token: Token;
  readonly span: MarkdownSpan;
  readonly nodes: readonly ChildNode[];
}

type BlockSource =
  | { readonly kind: "token"; readonly token: Token; }
  | { readonly kind: "pin"; readonly pin: BlockPin; };

type RenderedBlock = BlockSource & { readonly nodes: readonly ChildNode[]; };

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A" && node.hasAttribute("href")) {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

export class MarkdownBlocks {
  #article: HTMLElement;
  #blocks: RenderedBlock[] | null = [];
  #links = "{}";

  constructor(
    article: HTMLElement
  ) {
    this.#article = article;
  }

  get blockwise(): boolean {
    return this.#blocks !== null;
  }

  render(
    markdown: string,
    pin: BlockPin | null
  ): void {
    const tokens = marked.lexer(markdown);
    if (tokens.some(leavesElementsOpen)) {
      this.#blocks = null;
      this.#article.replaceChildren(MarkdownBlocks.#sanitize(marked.parser(tokens)));

      return;
    }

    const links = JSON.stringify(tokens.links);
    if (this.#blocks === null || links !== this.#links) {
      this.#blocks = [];
      this.#links = links;
      this.#article.replaceChildren();
    }

    const previous = this.#blocks;
    const sources = MarkdownBlocks.#sources(tokens, pin);
    const kept = previous.findIndex((block) => block.kind === "pin" && block.pin === pin);
    const pinned = sources.findIndex((source) => source.kind === "pin");
    this.#blocks = kept === -1 || pinned === -1 ?
      this.#patch(previous, sources, tokens.links, null) :
      [
        ...this.#patch(
          previous.slice(0, kept),
          sources.slice(0, pinned),
          tokens.links,
          previous[kept].nodes[0] ?? null
        ),
        previous[kept],
        ...this.#patch(previous.slice(kept + 1), sources.slice(pinned + 1), tokens.links, null)
      ];
  }

  at(
    offset: number
  ): LocatedBlock | undefined {
    return this.#located().find((block) => block.span.end > offset);
  }

  after(
    span: MarkdownSpan
  ): LocatedBlock | undefined {
    return this.#located().find((block) => block.span.start >= span.end);
  }

  before(
    span: MarkdownSpan
  ): LocatedBlock | undefined {
    return this.#located().findLast((block) => block.span.end <= span.start);
  }

  holding(
    node: ChildNode
  ): LocatedBlock | undefined {
    return this.#located().find((block) => block.nodes.includes(node));
  }

  #located(): LocatedBlock[] {
    const located: LocatedBlock[] = [];
    let start = 0;
    for (const block of this.#blocks ?? []) {
      if (block.kind === "pin") {
        start = block.pin.span.end;
        continue;
      }

      const span = new MarkdownSpan(start, start + block.token.raw.length);
      start = span.end;
      if (block.nodes.length > 0) {
        located.push({
          token: block.token,
          span,
          nodes: block.nodes
        });
      }
    }

    return located;
  }

  #patch(
    previous: RenderedBlock[],
    sources: BlockSource[],
    links: TokensList["links"],
    boundary: ChildNode | null
  ): RenderedBlock[] {
    const { start, beforeEnd: previousEnd, afterEnd: end } = changedSpan(
      previous,
      sources,
      MarkdownBlocks.#same
    );
    if (start === previousEnd && start === end) {
      return previous;
    }

    for (const block of previous.slice(start, previousEnd)) {
      for (const node of block.nodes) {
        node.remove();
      }
    }
    const following = previous
      .slice(previousEnd)
      .find((block) => block.nodes.length > 0)?.nodes[0] ?? boundary;
    const changedSources = sources.slice(start, end);
    const fragment = MarkdownBlocks.#sanitize(changedSources.map((source) => {
      const html = source.kind === "token" ?
        marked.parser(Object.assign([source.token], { links })) :
        "";

      return `<div>${html}</div>`;
    }).join(""));
    const changed = Array.from(fragment.children).map((wrapper, index): RenderedBlock => {
      const source = changedSources[index];
      const nodes = source.kind === "pin" ? [source.pin.element] : Array.from(wrapper.childNodes);
      wrapper.replaceWith(...nodes);

      return {
        ...source,
        nodes
      };
    });
    this.#article.insertBefore(fragment, following);

    return [
      ...previous.slice(0, start),
      ...changed,
      ...previous.slice(previousEnd)
    ];
  }

  static #sources(
    tokens: TokensList,
    pin: BlockPin | null
  ): BlockSource[] {
    if (pin === null) {
      return tokens.map((token): BlockSource => {
        return {
          kind: "token",
          token
        };
      });
    }

    const pinned: BlockSource = {
      kind: "pin",
      pin
    };
    const sources: BlockSource[] = [];
    let placed = false;
    let offset = 0;
    for (const token of tokens) {
      const start = offset;
      offset += token.raw.length;
      const covered = pin.span.intersects(start, offset);
      if (!placed && (covered || start >= pin.span.end)) {
        sources.push(pinned);
        placed = true;
      }
      if (!covered) {
        sources.push({
          kind: "token",
          token
        });
      }
    }
    if (!placed) {
      sources.push(pinned);
    }

    return sources;
  }

  static #same(
    block: RenderedBlock,
    source: BlockSource
  ): boolean {
    if (block.kind === "token" && source.kind === "token") {
      return block.token.raw === source.token.raw && block.token.type === source.token.type;
    }

    return block.kind === "pin" && source.kind === "pin" && block.pin === source.pin;
  }

  static #sanitize(
    html: string
  ): DocumentFragment {
    const fragment = DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true
    });
    if (fragment === null) {
      throw new Error("DOMPurify did not return a document fragment");
    }
    highlightFences(fragment);

    return fragment;
  }
}
