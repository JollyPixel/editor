// Import Internal Dependencies
import type { MarkdownBlocks } from "../MarkdownBlocks.ts";
import { ArticleCleanup } from "./ArticleCleanup.ts";
import type { ArticleSelection } from "./ArticleSelection.ts";
import { BlockRetype } from "./BlockRetype.ts";
import { closestElement } from "./closestElement.ts";
import { CodeBlock } from "./CodeBlock.ts";
import { createDraft } from "./emptyLines.ts";
import { Island } from "./Island.ts";
import type { IslandSelection } from "./IslandSelection.ts";
import {
  INLINE_COMMANDS,
  markdownFormatAt,
  type InlineFormat,
  type MarkdownBlockType
} from "./MarkdownFormat.ts";
import { toggleInlineCode } from "./toggleInlineCode.ts";
import {
  typedBlockType,
  typedFenceLanguage
} from "./typedMarkers.ts";

export interface ArticleEditorOptions {
  article: HTMLElement;
  blocks: MarkdownBlocks;
  selection: ArticleSelection;
  islands: IslandSelection;
}

export interface LinkTarget {
  readonly range: Range;
  readonly url: string | null;
}

export class ArticleEditor {
  #article: HTMLElement;
  #blocks: MarkdownBlocks;
  #selection: ArticleSelection;
  #islands: IslandSelection;
  #cleanup: ArticleCleanup;

  constructor(
    options: ArticleEditorOptions
  ) {
    this.#article = options.article;
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#islands = options.islands;
    this.#cleanup = new ArticleCleanup(options.article);
  }

  tidy(): void {
    if (this.#cleanup.needed) {
      this.#selection.keepThrough(() => this.#cleanup.apply());
    }
    this.#blocks.pad();
  }

  intercepts(
    event: InputEvent
  ): boolean {
    const { range } = this.#selection;
    if (range === null) {
      return false;
    }
    if (this.#islands.current !== null && event.inputType.startsWith("insert")) {
      this.clearIsland();

      return false;
    }

    switch (event.inputType) {
      case "insertText":
        return event.data === " " && range.collapsed && this.#applyMarker(range);
      case "insertParagraph":
        return this.#breakLine(range);
      case "insertLineBreak":
        return this.#insertInCode(range, "\n") || markdownFormatAt(range).style.startsWith("heading-");
      case "deleteContentBackward":
        return range.collapsed && this.#deleteBackward(range);
      case "deleteContentForward":
        return range.collapsed && this.#deleteForward(range);
      case "formatBold":
        return markdownFormatAt(range).style !== "paragraph";
      case "formatItalic":
      case "formatStrikeThrough":
        return markdownFormatAt(range).style === "code";
      case "formatUnderline":
      case "insertFromDrop":
      case "deleteByDrag":
        return true;
      default:
        return false;
    }
  }

  paste(
    text: string
  ): void {
    this.clearIsland();
    const { range } = this.#selection;
    const pasted = text.replace(/\r\n?/g, "\n");
    if (range === null || this.#insertInCode(range, pasted)) {
      return;
    }

    const lines = pasted.split(/\n+/).filter((line, index) => line !== "" || index === 0);
    lines.forEach((line, index) => {
      if (index > 0) {
        document.execCommand("insertParagraph");
      }
      if (line !== "") {
        document.execCommand("insertText", false, line);
      }
    });
  }

  format(
    format: InlineFormat
  ): void {
    const range = this.#selection.recall();
    if (range === null) {
      return;
    }

    const command = INLINE_COMMANDS.get(format);
    if (command === undefined) {
      this.#selection.keepThrough(() => toggleInlineCode(this.#article, range));
    }
    else {
      document.execCommand(command);
    }
  }

  retype(
    type: MarkdownBlockType
  ): void {
    const range = this.#selection.recall();
    if (range === null) {
      return;
    }

    const blocks = this.#selection.covering(range);
    const items = blocks
      .flatMap((block) => Array.from(block.children))
      .filter((child) => range.intersectsNode(child));
    this.#retype(blocks, markdownFormatAt(range).container === type ? "paragraph" : type, items);
  }

  linkTarget(): LinkTarget | null {
    const range = this.#selection.recall();
    if (range === null || markdownFormatAt(range).style === "code") {
      return null;
    }

    const anchor = closestElement(range.startContainer, "a");
    const words = range.cloneRange();
    if (anchor !== null) {
      words.selectNodeContents(anchor);
    }

    return {
      range: words,
      url: anchor?.getAttribute("href") ?? null
    };
  }

  link(
    url: string
  ): void {
    const range = this.#selection.recall();
    if (range === null) {
      return;
    }

    const anchor = closestElement(range.startContainer, "a");
    if (anchor !== null) {
      anchor.setAttribute("href", url);
      this.#blocks.touch(anchor);
    }
    else if (range.collapsed) {
      const inserted = document.createElement("a");
      inserted.href = url;
      inserted.textContent = url;
      range.insertNode(inserted);
      range.setStartAfter(inserted);
      this.#selection.select(range);
    }
    else {
      document.execCommand("createLink", false, url);
    }
  }

  unlink(): void {
    const range = this.#selection.recall();
    const anchor = range === null ? null : closestElement(range.startContainer, "a");
    if (anchor !== null) {
      this.#selection.keepThrough(() => anchor.replaceWith(...anchor.childNodes));
    }
  }

  clearIsland(): void {
    const island = this.#islands.current;
    if (island !== null) {
      this.#islands.release();
      this.#clear(island.element);
    }
  }

  #clear(
    block: HTMLElement
  ): void {
    const draft = createDraft();
    block.replaceWith(draft);
    this.#selection.placeIn(draft);
  }

  #retype(
    blocks: readonly HTMLElement[],
    type: MarkdownBlockType,
    items: Iterable<Element> = []
  ): void {
    this.#selection.keepThrough(() => new BlockRetype(type, items).apply(blocks));
  }

  #applyMarker(
    range: Range
  ): boolean {
    const line = this.#blocks.holding(range.startContainer);
    if (line?.tagName !== "P") {
      return false;
    }

    const typed = ArticleEditor.#before(line, range);
    const type = typedBlockType(typed.toString());
    if (type === null) {
      return false;
    }

    typed.deleteContents();
    if (line.textContent === "") {
      line.replaceChildren(document.createElement("br"));
    }
    this.#selection.placeIn(line);
    this.#retype([line], type);

    return true;
  }

  #breakLine(
    range: Range
  ): boolean {
    if (this.#insertInCode(range, "\n")) {
      return true;
    }
    const block = this.#blocks.holding(range.startContainer);
    if (block === null || !range.collapsed) {
      return false;
    }

    const language = block.tagName === "P" ? typedFenceLanguage(block.textContent ?? "") : null;
    if (language !== null) {
      const code = CodeBlock.create(language);
      block.replaceWith(code.element);
      this.#selection.placeIn(code.element);

      return true;
    }

    const line = closestElement(range.startContainer, "p");
    if (block.tagName !== "BLOCKQUOTE" || line?.parentElement !== block || line.textContent !== "") {
      return false;
    }
    this.#leaveQuote(block, line);

    return true;
  }

  #leaveQuote(
    quote: HTMLElement,
    line: HTMLElement
  ): void {
    const lines = Array.from(quote.children);
    const rest = lines.slice(lines.indexOf(line) + 1);
    const draft = createDraft();
    line.remove();
    quote.after(draft);
    if (rest.length > 0) {
      const tail = document.createElement("blockquote");
      tail.append(...rest);
      draft.after(tail);
    }
    if (quote.childElementCount === 0) {
      quote.remove();
    }
    this.#selection.placeIn(draft);
  }

  #insertInCode(
    range: Range,
    text: string
  ): boolean {
    const element = closestElement(range.startContainer, "pre");
    if (element === null || !element.contains(range.endContainer)) {
      return false;
    }

    this.#selection.select(new CodeBlock(element).insert(text, range));

    return true;
  }

  #deleteBackward(
    range: Range
  ): boolean {
    const block = this.#blocks.holding(range.startContainer);
    if (block === null) {
      return false;
    }

    const item = closestElement(range.startContainer, "li");
    if (item?.parentElement === block && ArticleEditor.#isEmpty(ArticleEditor.#before(item, range))) {
      this.#retype([block], "paragraph", [item]);

      return true;
    }
    if (!ArticleEditor.#isEmpty(ArticleEditor.#before(block, range))) {
      return false;
    }

    const isCode = CodeBlock.holds(block);
    const text = isCode ? new CodeBlock(block).text : block.textContent;
    if (block.tagName !== "P" && text === "" && block.querySelector("img") === null) {
      this.#clear(block);

      return true;
    }
    if (block.tagName === "BLOCKQUOTE") {
      this.#retype([block], "paragraph");

      return true;
    }

    return this.#selectIsland(block.previousElementSibling) || isCode;
  }

  #deleteForward(
    range: Range
  ): boolean {
    const block = this.#blocks.holding(range.startContainer);
    if (block === null) {
      return false;
    }

    const after = range.cloneRange();
    after.setEnd(block, block.childNodes.length);
    if (!ArticleEditor.#isEmpty(after)) {
      return false;
    }
    const next = block.nextElementSibling;

    return this.#selectIsland(next) || CodeBlock.holds(block) || (next !== null && CodeBlock.holds(next));
  }

  #selectIsland(
    element: Element | null
  ): boolean {
    if (!(element instanceof HTMLElement && Island.holds(element))) {
      return false;
    }

    this.#islands.select(new Island(element));

    return true;
  }

  static #isEmpty(
    range: Range
  ): boolean {
    return range.toString().trim() === "" && range.cloneContents().querySelector("img") === null;
  }

  static #before(
    element: Element,
    caret: Range
  ): Range {
    const before = document.createRange();
    before.setStart(element, 0);
    before.setEnd(caret.startContainer, caret.startOffset);

    return before;
  }
}
