// Import Internal Dependencies
import {
  inputHistoryStep,
  keyHistoryStep
} from "../../../text/historyStep.ts";
import {
  readBlock,
  type ArticleBlock
} from "../blocks/readBlock.ts";
import type { MarkdownBlocks } from "../blocks/MarkdownBlocks.ts";
import type { ArticleSource } from "../ArticleSource.ts";
import { ArticleEditor } from "./ArticleEditor.ts";
import { ArticleSelection } from "./ArticleSelection.ts";
import { ArticleTransaction } from "./ArticleTransaction.ts";
import { EditedCode } from "./EditedCode.ts";
import { IslandSelection } from "./IslandSelection.ts";
import type { MarkdownEdit } from "../blocks/MarkdownEdit.ts";
import {
  MarkdownEditEvent,
  MarkdownHistoryEvent
} from "./MarkdownEditEvent.ts";
import { MarkdownSelectEvent } from "./MarkdownSelectEvent.ts";
import {
  PLAIN_FORMAT,
  selectedFormat
} from "./MarkdownFormat.ts";
import "./MarkdownLinkField.ts";
import "./MarkdownToolbar.ts";

export interface EditingSessionOptions {
  view: HTMLElement;
  root: ShadowRoot;
  article: HTMLElement;
  blocks: MarkdownBlocks;
  source: () => ArticleSource;
}

export class EditingSession {
  #view: HTMLElement;
  #root: ShadowRoot;
  #article: HTMLElement;
  #blocks: MarkdownBlocks;
  #source: () => ArticleSource;
  #toolbar = document.createElement("jolly-markdown-toolbar");
  #linkField = document.createElement("jolly-markdown-link-field");
  #selection: ArticleSelection;
  #islands: IslandSelection;
  #editor: ArticleEditor;
  #transaction: ArticleTransaction;
  #editedCode: EditedCode;
  #listening = new AbortController();

  constructor(
    options: EditingSessionOptions
  ) {
    const { view, root, article, blocks, source } = options;
    this.#view = view;
    this.#root = root;
    this.#article = article;
    this.#blocks = blocks;
    this.#source = source;
    this.#selection = new ArticleSelection(root, article);
    this.#islands = new IslandSelection({
      blocks,
      selection: this.#selection
    });
    this.#editor = new ArticleEditor({
      article,
      blocks,
      selection: this.#selection,
      islands: this.#islands
    });
    this.#transaction = new ArticleTransaction({
      article,
      blocks,
      selection: this.#selection,
      committed: (edit) => this.#announce(edit)
    });
    this.#editedCode = new EditedCode({
      blocks,
      transaction: this.#transaction
    });
    this.#toolbar.actions = {
      format: (format) => this.#transaction.run(() => this.#editor.format(format)),
      retype: (type) => this.#transaction.run(() => this.#editor.retype(type)),
      openLink: () => this.#openLink()
    };
    this.#linkField.actions = {
      link: (url) => this.#transaction.run(() => this.#editor.link(url)),
      unlink: () => this.#transaction.run(() => this.#editor.unlink()),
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

  #replace(
    change: () => void
  ): void {
    this.#transaction.replace(change);
    this.#showWritable();
  }

  #announce(
    edit: MarkdownEdit
  ): void {
    this.#showEmpty();
    if (!edit.empty) {
      const { range } = this.#selection;
      if (range !== null) {
        this.#editedCode.note(range.startContainer);
      }
      this.#view.dispatchEvent(new MarkdownEditEvent(edit));
    }
    this.#showFormat();
  }

  #announceSelection(): void {
    const { ends } = this.#selection;
    if (ends === null) {
      return;
    }

    const source = this.#source();
    const anchor = source.offsetAt(ends.anchor);
    const head = source.offsetAt(ends.focus);
    if (anchor !== null && head !== null) {
      this.#view.dispatchEvent(new MarkdownSelectEvent(anchor, head));
    }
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
    this.#toolbar.format = range === null ? PLAIN_FORMAT : selectedFormat(range);
  }

  #openLink(): void {
    const target = this.#editor.linkTarget();
    if (target !== null) {
      this.#linkField.open(target.range, target.url);
    }
  }

  #leaveField(
    block: ArticleBlock
  ): void {
    if (block.kind !== "island") {
      this.#selection.placeIn(block.element);

      return;
    }

    const index = Array.from(this.#article.children).indexOf(block.element);
    this.#replace(() => this.#blocks.settle());
    const settled = this.#article.children[index];
    if (!(settled instanceof HTMLElement)) {
      return;
    }
    const shown = readBlock(settled);
    if (shown.kind === "island") {
      this.#islands.select(shown);
    }
    else {
      this.#selection.placeIn(settled);
    }
  }

  readonly #onInput = (
    event: Event
  ): void => {
    if (event.target instanceof HTMLInputElement) {
      this.#editedCode.note(event.target);
    }
    if (event instanceof InputEvent && event.isComposing) {
      this.#transaction.commitComposing();
    }
    else {
      this.#transaction.commit();
    }
  };

  readonly #onCompositionEnd = (): void => {
    this.#transaction.commit();
  };

  readonly #onBeforeInput = (
    event: InputEvent
  ): void => {
    if (event.target !== this.#article) {
      return;
    }

    const step = inputHistoryStep(event);
    if (step !== null) {
      event.preventDefault();
      this.#view.dispatchEvent(new MarkdownHistoryEvent(step));
    }
    else if (!event.isComposing && this.#editor.handle(event)) {
      event.preventDefault();
      this.#transaction.commit();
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
        this.#leaveField(block);
      }

      return;
    }

    if (this.#islands.key(event)) {
      event.preventDefault();
      this.#transaction.commit();

      return;
    }

    const step = keyHistoryStep(event);
    if (step !== null) {
      event.preventDefault();
      this.#view.dispatchEvent(new MarkdownHistoryEvent(step));
    }
    else if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "k") {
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
    this.#transaction.run(() => this.#editor.paste(event.clipboardData?.getData("text/plain") ?? ""));
  };

  readonly #onPointerDown = (
    event: PointerEvent
  ): void => {
    this.#islands.pointerDown(event.composedPath());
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
    this.#islands.click(path[0]);
  };

  readonly #onFocusOut = (
    event: FocusEvent
  ): void => {
    const next = event.relatedTarget;
    if (this.#transaction.replacing || !document.hasFocus()) {
      return;
    }

    if (next instanceof Node && this.#article.contains(next)) {
      if (event.target instanceof HTMLTextAreaElement) {
        this.#replace(() => this.#blocks.settle());
      }
    }
    else if (next !== this.#toolbar && next !== this.#linkField) {
      this.#editedCode.recolor(null);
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
    this.#editedCode.recolor(range.startContainer);
    this.#showFormat();
    this.#announceSelection();
  };
}
