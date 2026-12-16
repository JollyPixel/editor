// Import Internal Dependencies
import type { MarkdownBlocks } from "../blocks/MarkdownBlocks.ts";
import type { ArticleSelection } from "./ArticleSelection.ts";
import { BlockRetype } from "./BlockRetype.ts";
import { closestElement } from "./closestElement.ts";
import { CodeBlock } from "../blocks/CodeBlock.ts";
import { createDraft } from "../blocks/emptyLines.ts";
import type { IslandSelection } from "./IslandSelection.ts";
import {
  INLINE_COMMANDS,
  containerAt,
  textStyleAt,
  type InlineFormat,
  type MarkdownBlockType
} from "./MarkdownFormat.ts";
import {
  readBlock,
  type ArticleBlock
} from "../blocks/readBlock.ts";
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

  constructor(
    options: ArticleEditorOptions
  ) {
    this.#article = options.article;
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#islands = options.islands;
  }

  handle(
    event: InputEvent
  ): boolean {
    const { range } = this.#selection;
    if (range === null) {
      return false;
    }
    if (event.inputType.startsWith("insert") && this.#islands.clear()) {
      return false;
    }

    switch (event.inputType) {
      case "insertText":
        return event.data === " " && range.collapsed && this.#applyMarker(range);
      case "insertParagraph":
        return this.#breakLine(range);
      case "insertLineBreak":
        return this.#insert(range, "\n") || textStyleAt(range).startsWith("heading-");
      case "deleteContentBackward":
      case "deleteWordBackward":
      case "deleteSoftLineBackward":
      case "deleteHardLineBackward":
        return range.collapsed && this.#deleteBackward(range);
      case "deleteContentForward":
      case "deleteWordForward":
      case "deleteSoftLineForward":
      case "deleteHardLineForward":
        return range.collapsed && this.#deleteForward(range);
      case "formatBold":
        return textStyleAt(range) !== "paragraph";
      case "formatItalic":
      case "formatStrikeThrough":
        return textStyleAt(range) === "code";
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
    this.#islands.clear();
    const { range } = this.#selection;
    const pasted = text.replace(/\r\n?/g, "\n");
    if (range === null || this.#insert(range, pasted)) {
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
    this.#retype(blocks, containerAt(range) === type ? "paragraph" : type, items);
  }

  linkTarget(): LinkTarget | null {
    const range = this.#selection.recall();
    if (range === null || textStyleAt(range) === "code") {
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
    const line = this.#blocks.holding(range.startContainer)?.element;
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
    if (this.#insert(range, "\n")) {
      return true;
    }
    const block = this.#blocks.holding(range.startContainer)?.element;
    if (block === undefined || !range.collapsed) {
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

  #insert(
    range: Range,
    text: string
  ): boolean {
    const caret = this.#blocks.holding(range.startContainer)?.insert(text, range) ?? null;
    if (caret === null) {
      return false;
    }

    this.#selection.select(caret);

    return true;
  }

  #deleteBackward(
    range: Range
  ): boolean {
    const block = this.#blocks.holding(range.startContainer);
    if (block === null) {
      return false;
    }

    const { element } = block;
    const item = closestElement(range.startContainer, "li");
    if (item?.parentElement === element && ArticleEditor.#isEmpty(ArticleEditor.#before(item, range))) {
      this.#retype([element], "paragraph", [item]);

      return true;
    }
    const before = ArticleEditor.#before(element, range);
    if (!ArticleEditor.#isEmpty(before) || (block.kind === "code" && before.toString() !== "")) {
      return false;
    }

    if (element.tagName !== "P" && block.empty) {
      const draft = createDraft();
      element.replaceWith(draft);
      this.#selection.placeIn(draft);

      return true;
    }
    if (element.tagName === "BLOCKQUOTE") {
      this.#retype([element], "paragraph");

      return true;
    }

    const previous = element.previousElementSibling;
    const above = previous instanceof HTMLElement ? readBlock(previous) : null;
    if (block.empty && above?.kind === "code") {
      element.remove();
      this.#selection.placeIn(above.element, above.text.length);

      return true;
    }

    return this.#stopsAt(block, above);
  }

  #deleteForward(
    range: Range
  ): boolean {
    const block = this.#blocks.holding(range.startContainer);
    if (block === null) {
      return false;
    }

    const after = range.cloneRange();
    after.setEnd(block.element, block.element.childNodes.length);
    if (!ArticleEditor.#isEmpty(after)) {
      return false;
    }
    const next = block.element.nextElementSibling;

    return this.#stopsAt(block, next instanceof HTMLElement ? readBlock(next) : null);
  }

  #stopsAt(
    block: ArticleBlock,
    beside: ArticleBlock | null
  ): boolean {
    if (beside?.kind === "island") {
      this.#islands.select(beside);
    }

    return !block.flows || beside?.flows === false;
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
