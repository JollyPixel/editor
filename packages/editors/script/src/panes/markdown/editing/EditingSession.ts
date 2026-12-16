// Import Internal Dependencies
import type { MarkdownBlocks } from "../MarkdownBlocks.ts";
import { ArticleEditor } from "./ArticleEditor.ts";
import { ArticleSelection } from "./ArticleSelection.ts";
import { closestElement } from "./closestElement.ts";
import { CodeBlock } from "./CodeBlock.ts";
import { Island } from "./Island.ts";
import { IslandSelection } from "./IslandSelection.ts";
import {
  MarkdownEditEvent,
  MarkdownHistoryEvent
} from "./MarkdownEditEvent.ts";
import {
  PLAIN_FORMAT,
  markdownFormatAt
} from "./MarkdownFormat.ts";
import "./MarkdownLinkField.ts";
import "./MarkdownToolbar.ts";

export interface EditingSessionOptions {
  view: HTMLElement;
  root: ShadowRoot;
  article: HTMLElement;
  blocks: MarkdownBlocks;
}

// CONSTANTS
const kMoveKeys = new Set([
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "End",
  "Escape",
  "Home",
  "PageDown",
  "PageUp"
]);

export class EditingSession {
  #view: HTMLElement;
  #root: ShadowRoot;
  #article: HTMLElement;
  #blocks: MarkdownBlocks;
  #toolbar = document.createElement("jolly-markdown-toolbar");
  #linkField = document.createElement("jolly-markdown-link-field");
  #selection: ArticleSelection;
  #islands: IslandSelection;
  #editor: ArticleEditor;
  #editedCode: HTMLElement | null = null;
  #rendering = false;
  #listening = new AbortController();

  constructor(
    options: EditingSessionOptions
  ) {
    const { view, root, article, blocks } = options;
    this.#view = view;
    this.#root = root;
    this.#article = article;
    this.#blocks = blocks;
    this.#selection = new ArticleSelection(root, article);
    this.#islands = new IslandSelection(this.#selection);
    this.#editor = new ArticleEditor({
      article,
      blocks,
      selection: this.#selection,
      islands: this.#islands
    });
    this.#toolbar.actions = {
      format: (format) => this.#run(() => this.#editor.format(format)),
      retype: (type) => this.#run(() => this.#editor.retype(type)),
      openLink: () => this.#openLink()
    };
    this.#linkField.actions = {
      link: (url) => this.#run(() => this.#editor.link(url)),
      unlink: () => this.#run(() => this.#editor.unlink()),
      cancelled: () => {
        this.#selection.recall();
      }
    };
    article.before(this.#toolbar);
    article.after(this.#linkField);
    document.execCommand("defaultParagraphSeparator", false, "p");
    this.#listen();
    this.#showWritable();
  }

  render(
    markdown: string
  ): void {
    this.#replace(() => this.#blocks.render(markdown));
  }

  dispose(): void {
    this.#listening.abort();
    this.#toolbar.remove();
    this.#linkField.remove();
    this.#labelArticle(false);
    this.#article.removeAttribute("data-empty");
  }

  #listen(): void {
    const { signal } = this.#listening;
    this.#article.addEventListener("pointerdown", this.#onPointerDown, { signal });
    this.#article.addEventListener("click", this.#onClick, { signal });
    this.#article.addEventListener("beforeinput", this.#onBeforeInput, { signal });
    this.#article.addEventListener("input", this.#onInput, { signal });
    this.#article.addEventListener("compositionend", this.#onCompositionEnd, { signal });
    this.#article.addEventListener("keydown", this.#onKeyDown, { signal });
    this.#article.addEventListener("paste", this.#onPaste, { signal });
    this.#article.addEventListener("focusout", this.#onFocusOut, { signal });
    document.addEventListener("selectionchange", this.#onSelectionChange, { signal });
  }

  #run(
    command: () => void
  ): void {
    command();
    this.#sync();
  }

  #replace(
    change: () => void
  ): void {
    this.#rendering = true;
    try {
      this.#selection.keepThrough(change);
    }
    finally {
      this.#rendering = false;
    }
    this.#showWritable();
  }

  #sync(): void {
    const edit = this.#blocks.absorb();
    this.#showEmpty();
    if (!edit.empty) {
      this.#view.dispatchEvent(new MarkdownEditEvent(edit));
    }
    this.#showFormat();
  }

  #showWritable(): void {
    const writable = this.#blocks.blockwise;
    if ((this.#article.contentEditable === "true") !== writable) {
      this.#labelArticle(writable);
    }
    this.#toolbar.disabled = !writable;
    this.#showEmpty();
  }

  #labelArticle(
    writable: boolean
  ): void {
    this.#article.contentEditable = writable ? "true" : "inherit";
    this.#article.role = writable ? "textbox" : null;
    this.#article.ariaMultiLine = writable ? "true" : null;
    this.#article.ariaLabel = writable ? "Markdown text" : null;
  }

  #showEmpty(): void {
    this.#article.toggleAttribute(
      "data-empty",
      this.#article.childElementCount < 2 && this.#blocks.markdown.trim() === ""
    );
  }

  #showFormat(): void {
    const { range } = this.#selection;
    this.#toolbar.format = range === null ? PLAIN_FORMAT : markdownFormatAt(range);
  }

  #openLink(): void {
    const target = this.#editor.linkTarget();
    if (target !== null) {
      this.#linkField.open(target.range, target.url);
    }
  }

  #openIsland(
    island: Island
  ): void {
    this.#islands.release();
    island.openSource();
  }

  #leaveCode(
    caret: Node | null
  ): void {
    const code = this.#editedCode;
    if (code === null || (caret !== null && code.contains(caret))) {
      return;
    }

    this.#editedCode = null;
    if (code.isConnected) {
      this.#run(() => new CodeBlock(code).recolor());
    }
  }

  readonly #onInput = (
    event: Event
  ): void => {
    const { target } = event;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      const block = this.#blocks.holding(target);
      if (block === null) {
        return;
      }
      if (target instanceof HTMLInputElement) {
        new CodeBlock(block).language = target.value;
        this.#editedCode = block;
      }
      this.#run(() => this.#blocks.touch(block));

      return;
    }

    if (!(event instanceof InputEvent && event.isComposing)) {
      this.#editor.tidy();
    }
    const { range } = this.#selection;
    if (range !== null) {
      this.#editedCode = closestElement(range.startContainer, "pre") ?? this.#editedCode;
    }
    this.#sync();
  };

  readonly #onCompositionEnd = (): void => {
    this.#run(() => this.#editor.tidy());
  };

  readonly #onBeforeInput = (
    event: InputEvent
  ): void => {
    if (event.target !== this.#article) {
      return;
    }

    if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
      event.preventDefault();
      this.#view.dispatchEvent(new MarkdownHistoryEvent(event.inputType === "historyUndo" ? "undo" : "redo"));
    }
    else if (!event.isComposing && this.#editor.intercepts(event)) {
      event.preventDefault();
      this.#sync();
    }
  };

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    if (event.isComposing) {
      return;
    }
    if (event.target !== this.#article) {
      const block = event.target instanceof Node ? this.#blocks.holding(event.target) : null;
      if (event.key === "Escape" && block !== null) {
        event.preventDefault();
        this.#selection.placeIn(this.#article);
      }

      return;
    }

    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (kMoveKeys.has(event.key) || (command && key === "a")) {
      this.#islands.release();
      this.#showFormat();
    }
    const island = this.#islands.current;
    if (island !== null && event.key === "Enter") {
      event.preventDefault();
      this.#openIsland(island);
    }
    else if (island !== null && (event.key === "Backspace" || event.key === "Delete")) {
      event.preventDefault();
      this.#run(() => this.#editor.clearIsland());
    }
    else if (command && (key === "z" || key === "y")) {
      event.preventDefault();
      this.#view.dispatchEvent(new MarkdownHistoryEvent(key === "y" || event.shiftKey ? "redo" : "undo"));
    }
    else if (command && event.shiftKey && key === "k") {
      event.preventDefault();
      this.#openLink();
    }
  };

  readonly #onPaste = (
    event: ClipboardEvent
  ): void => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }

    event.preventDefault();
    this.#run(() => this.#editor.paste(event.clipboardData?.getData("text/plain") ?? ""));
  };

  readonly #onPointerDown = (
    event: PointerEvent
  ): void => {
    const island = this.#islands.current;
    if (island !== null && !event.composedPath().includes(island.element)) {
      this.#islands.release();
    }
  };

  readonly #onClick = (
    event: MouseEvent
  ): void => {
    if (!this.#blocks.blockwise) {
      return;
    }

    const path = event.composedPath();
    if (path.some((target) => target instanceof HTMLAnchorElement)) {
      event.preventDefault();
    }
    const block = path[0] instanceof Node ? this.#blocks.holding(path[0]) : null;
    if (block === null || !Island.holds(block)) {
      return;
    }

    const island = new Island(block);
    if (Island.opensSource(path[0])) {
      this.#openIsland(island);
    }
    else if (!island.open) {
      this.#islands.select(island);
      this.#showFormat();
    }
  };

  readonly #onFocusOut = (
    event: FocusEvent
  ): void => {
    const next = event.relatedTarget;
    if (this.#rendering || !document.hasFocus()) {
      return;
    }

    if (next instanceof Node && this.#article.contains(next)) {
      if (event.target instanceof HTMLTextAreaElement) {
        this.#replace(() => this.#blocks.settle());
      }
    }
    else if (next !== this.#toolbar && next !== this.#linkField) {
      this.#leaveCode(null);
      this.#islands.release();
      this.#replace(() => this.#blocks.settle());
      this.#showFormat();
    }
  };

  readonly #onSelectionChange = (): void => {
    const { range } = this.#selection;
    if (range === null || this.#root.activeElement !== this.#article) {
      return;
    }

    this.#selection.remember();
    this.#leaveCode(range.startContainer);
    this.#showFormat();
  };
}
