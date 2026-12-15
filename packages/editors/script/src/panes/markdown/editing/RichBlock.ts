// Import Internal Dependencies
import type { InlineFormat } from "./MarkdownFormatBar.ts";
import { MarkdownSpan } from "./MarkdownSpan.ts";
import {
  MarkdownWriter,
  type MarkdownBlockType
} from "./MarkdownWriter.ts";
import type {
  CaretEdge,
  CaretPlacement,
  ShadowCaret
} from "./ShadowCaret.ts";

export interface RichBlockOptions {
  element: HTMLElement;
  span: MarkdownSpan;
  original: string | null;
  caret: ShadowCaret;
}

export interface BlockSplit {
  readonly head: string;
  readonly tail: string;
}

// CONSTANTS
const kSplitTags = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6"]);
const kExecCommands: Readonly<Record<Exclude<InlineFormat, "code">, string>> = {
  bold: "bold",
  italic: "italic",
  strike: "strikeThrough"
};

export class RichBlock {
  static draft(
    at: number,
    caret: ShadowCaret
  ): RichBlock {
    return new RichBlock({
      element: document.createElement("p"),
      span: new MarkdownSpan(at),
      original: null,
      caret
    });
  }

  readonly element: HTMLElement;
  span: MarkdownSpan;

  #original: string | null;
  #caret: ShadowCaret;
  #savedRange: Range | null = null;

  constructor(
    options: RichBlockOptions
  ) {
    this.element = options.element;
    this.element.contentEditable = "true";
    this.span = options.span;
    this.#original = options.original;
    this.#caret = options.caret;
  }

  get splittable(): boolean {
    return kSplitTags.has(this.element.tagName);
  }

  serialize(
    markdown: string
  ): string {
    return this.#placed(markdown, MarkdownWriter.block(this.element, this.#original ?? ""));
  }

  retyped(
    type: MarkdownBlockType,
    markdown: string
  ): string {
    return this.#placed(markdown, MarkdownWriter.retyped(this.element, type));
  }

  inlineMarkdown(): string {
    return MarkdownWriter.inline(this.element.childNodes);
  }

  split(
    markdown: string
  ): BlockSplit | null {
    const range = this.#caret.range(this.element);
    if (range === null) {
      return null;
    }

    range.deleteContents();
    const tailRange = document.createRange();
    tailRange.setStart(range.endContainer, range.endOffset);
    tailRange.setEnd(this.element, this.element.childNodes.length);
    const tail = MarkdownWriter.inline(tailRange.extractContents().childNodes).trim();
    const head = this.serialize(markdown);
    if (head === "" && this.#original === null) {
      return null;
    }

    return {
      head,
      tail
    };
  }

  format(
    format: InlineFormat
  ): void {
    if (format !== "code") {
      document.execCommand(kExecCommands[format]);

      return;
    }

    const range = this.#caret.range(this.element);
    if (range === null) {
      return;
    }
    const container = range.commonAncestorContainer;
    const element = container instanceof Element ? container : container.parentElement;
    const code = element?.closest("code") ?? null;
    if (code !== null && this.element.contains(code)) {
      code.replaceWith(code.textContent ?? "");
    }
    else if (!range.collapsed) {
      const wrapper = document.createElement("code");
      wrapper.append(range.extractContents());
      range.insertNode(wrapper);
    }
  }

  saveSelection(): boolean {
    this.#savedRange = this.#caret.range(this.element)?.cloneRange() ?? null;

    return this.#savedRange !== null;
  }

  restoreSelection(): void {
    if (this.#savedRange !== null) {
      this.#caret.restore(this.element, this.#savedRange);
    }
  }

  link(
    url: string
  ): void {
    const range = this.#savedRange;
    if (range === null) {
      return;
    }

    const anchor = document.createElement("a");
    anchor.href = url;
    if (range.collapsed) {
      anchor.textContent = url;
    }
    else {
      anchor.append(range.extractContents());
    }
    range.insertNode(anchor);
    this.#savedRange = null;
    this.#caret.placeFromEnd(this.element, 0);
  }

  focus(
    placement: CaretPlacement
  ): void {
    this.#caret.position(this.element, placement);
  }

  fromEnd(): number | null {
    return this.#caret.fromEnd(this.element);
  }

  atEdge(
    edge: CaretEdge
  ): boolean {
    return this.#caret.atEdge(this.element, edge);
  }

  #placed(
    markdown: string,
    text: string
  ): string {
    if (this.#original !== null) {
      return text;
    }
    if (text.trim() === "") {
      return "";
    }

    const before = markdown.slice(0, this.span.start);
    const after = markdown.slice(this.span.end);
    const leading = before === "" ? "" : "\n".repeat(Math.max(0, 2 - (/\n*$/.exec(before)?.[0].length ?? 0)));
    const trailing = after === "" ? "" : "\n".repeat(Math.max(0, 2 - (/^\n*/.exec(after)?.[0].length ?? 0)));

    return `${leading}${text}${trailing}`;
  }
}
