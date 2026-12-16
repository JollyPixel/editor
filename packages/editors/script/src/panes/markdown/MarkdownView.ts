// Import Internal Dependencies
import { CODE_TOKEN_COLORS } from "../../syntax/tokens.ts";
import { MarkdownEdit } from "./editing/MarkdownEdit.ts";
import {
  MarkdownEditEvent,
  MarkdownHistoryEvent
} from "./editing/MarkdownEditEvent.ts";
import {
  FORMAT_BAR_STYLES,
  MarkdownFormatBar
} from "./editing/MarkdownFormatBar.ts";
import { MARKDOWN_STYLES } from "./editing/markdownStyles.ts";
import {
  MarkdownWriter,
  type MarkdownBlockType
} from "./editing/MarkdownWriter.ts";
import { RichBlock } from "./editing/RichBlock.ts";
import {
  ShadowCaret,
  type CaretEdge,
  type CaretPlacement
} from "./editing/ShadowCaret.ts";
import { SourceBlock } from "./editing/SourceBlock.ts";
import {
  MarkdownBlocks,
  type LocatedBlock
} from "./MarkdownBlocks.ts";

type EditedBlock = RichBlock | SourceBlock;

// CONSTANTS
const kRichTypes = new Set(["paragraph", "heading", "blockquote", "list"]);
const kEdgeKeys: Readonly<Record<string, CaretEdge>> = {
  ArrowUp: "up",
  ArrowLeft: "start",
  ArrowDown: "down",
  ArrowRight: "end"
};

export class MarkdownView extends HTMLElement {
  #article: HTMLElement;
  #blocks: MarkdownBlocks;
  #bar: MarkdownFormatBar;
  #caret: ShadowCaret;
  #markdown = "";
  #active: EditedBlock | null = null;
  #rendering = false;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CODE_TOKEN_COLORS.cssText + MARKDOWN_STYLES + FORMAT_BAR_STYLES;
    this.#article = document.createElement("article");
    this.#article.part.add("article");
    this.#blocks = new MarkdownBlocks(this.#article);
    this.#caret = new ShadowCaret(root);
    this.#bar = new MarkdownFormatBar({
      format: (format) => {
        this.#rich()?.format(format);
        this.#onInput();
      },
      retype: (type) => this.#retype(type),
      openLink: () => this.#openLink(),
      link: (url) => {
        this.#rich()?.link(url);
        this.#onInput();
      },
      restoreFocus: () => this.#rich()?.restoreSelection()
    });
    root.append(style, this.#bar.element, this.#article);

    this.#article.addEventListener("click", this.#onClick);
    this.#article.addEventListener("input", this.#onInput);
    this.#article.addEventListener("keydown", this.#onKeyDown);
    this.#article.addEventListener("beforeinput", this.#onBeforeInput);
    this.#article.addEventListener("focusout", this.#onFocusOut);
  }

  get markdown(): string {
    return this.#markdown;
  }

  set markdown(
    value: string
  ) {
    if (value === this.#markdown) {
      return;
    }

    const before = this.#markdown;
    this.#markdown = value;
    const active = this.#active;
    if (active !== null) {
      const edit = MarkdownEdit.between(before, value);
      const at = edit.mapPosition(active.span.start);
      const span = active.span.across(edit) ?? active.span.foundIn(before, value, at);
      if (span === null) {
        const fromEnd = this.#focused(active) ? active.fromEnd() : null;
        this.#finish();
        if (fromEnd !== null) {
          this.#activateAt(at, { fromEnd });
        }

        return;
      }
      active.span = span;
    }
    this.#render();
  }

  get editable(): boolean {
    return this.hasAttribute("editable");
  }

  set editable(
    value: boolean
  ) {
    this.toggleAttribute("editable", value);
    this.#bar.element.hidden = !value;
    if (!value) {
      this.#finish();
    }
  }

  #render(): void {
    const active = this.#active;
    const fromEnd = active !== null && this.#focused(active) ? active.fromEnd() : null;
    this.#rendering = true;
    try {
      this.#blocks.render(this.#markdown, active);
    }
    finally {
      this.#rendering = false;
    }
    if (!this.#blocks.blockwise) {
      this.#active = null;
    }
    else if (active !== null && fromEnd !== null && !this.#focused(active)) {
      active.focus({ fromEnd });
    }
    this.#bar.enabled = this.#rich() !== null;
  }

  #open(
    active: EditedBlock,
    caret: CaretPlacement
  ): void {
    this.#active = active;
    this.#render();
    active.focus(caret);
  }

  #activate(
    block: LocatedBlock,
    caret: CaretPlacement
  ): void {
    const element = block.nodes.find((node) => node instanceof HTMLElement);
    const rich = kRichTypes.has(block.token.type) &&
      block.nodes.every((node) => node === element || (node.textContent ?? "").trim() === "");
    this.#open(
      element !== undefined && rich && MarkdownWriter.canWrite(element) ?
        new RichBlock({
          element,
          span: block.span,
          original: block.token.raw,
          caret: this.#caret
        }) :
        new SourceBlock(block.token.raw, block.span, this.#caret),
      caret
    );
  }

  #activateAt(
    offset: number,
    caret: CaretPlacement
  ): void {
    const block = this.#blocks.at(offset);
    if (block !== undefined) {
      this.#activate(block, caret);
    }
  }

  #finish(): void {
    const active = this.#active;
    if (active === null) {
      return;
    }

    this.#active = null;
    active.element.removeAttribute("contenteditable");
    this.#render();
  }

  #rich(): RichBlock | null {
    return this.#active instanceof RichBlock ? this.#active : null;
  }

  #focused(
    active: EditedBlock
  ): boolean {
    return this.shadowRoot?.activeElement === active.element;
  }

  #commit(
    active: EditedBlock,
    text: string
  ): void {
    const current = active.span.textIn(this.#markdown);
    if (current === text) {
      return;
    }

    const edit = MarkdownEdit.between(current, text).shiftedBy(active.span.start);
    this.#markdown = edit.applyTo(this.#markdown);
    active.span = active.span.resized(text.length);
    this.dispatchEvent(new MarkdownEditEvent(edit));
  }

  readonly #onInput = (): void => {
    const active = this.#active;
    if (active !== null) {
      this.#commit(active, active.serialize(this.#markdown));
    }
  };

  readonly #onClick = (
    event: MouseEvent
  ): void => {
    if (!this.editable || !this.#blocks.blockwise) {
      return;
    }

    const path = event.composedPath();
    if (path.some((target) => target instanceof HTMLAnchorElement)) {
      event.preventDefault();
    }
    const active = this.#active;
    if (active !== null && path.includes(active.element)) {
      return;
    }

    const top = path.find(
      (target): target is ChildNode => target instanceof Node && target.parentNode === this.#article
    );
    this.#finish();
    if (top === undefined) {
      this.#open(RichBlock.draft(this.#markdown.length, this.#caret), "start");

      return;
    }
    const block = this.#blocks.holding(top);
    if (block !== undefined) {
      this.#activate(block, {
        x: event.clientX,
        y: event.clientY
      });
    }
  };

  readonly #onFocusOut = (
    event: FocusEvent
  ): void => {
    const active = this.#active;
    const next = event.relatedTarget;
    if (
      active === null ||
      this.#rendering ||
      event.target !== active.element ||
      (next instanceof Node && this.#bar.element.contains(next)) ||
      !document.hasFocus()
    ) {
      return;
    }

    this.#finish();
  };

  readonly #onBeforeInput = (
    event: InputEvent
  ): void => {
    if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
      event.preventDefault();
      this.dispatchEvent(new MarkdownHistoryEvent(event.inputType === "historyUndo" ? "undo" : "redo"));
    }
  };

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    const active = this.#active;
    if (active === null || event.isComposing) {
      return;
    }

    const rich = this.#rich();
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (command && (key === "z" || key === "y")) {
      event.preventDefault();
      this.dispatchEvent(new MarkdownHistoryEvent(key === "y" || event.shiftKey ? "redo" : "undo"));
    }
    else if (command && key === "k" && rich !== null) {
      event.preventDefault();
      this.#openLink();
    }
    else if (event.key === "Escape") {
      event.preventDefault();
      this.#finish();
    }
    else if (event.key === "Enter" && rich !== null && rich.splittable) {
      if (!event.shiftKey || rich.element.tagName !== "P") {
        event.preventDefault();
        if (!event.shiftKey) {
          this.#split(rich);
        }
      }
    }
    else if (event.key === "Backspace" && rich !== null && rich.splittable && rich.atEdge("start")) {
      event.preventDefault();
      this.#merge(rich);
    }
    else if (!event.shiftKey && !command && event.key in kEdgeKeys) {
      this.#leave(active, event);
    }
  };

  #leave(
    active: EditedBlock,
    event: KeyboardEvent
  ): void {
    const edge = kEdgeKeys[event.key];
    const forward = edge === "down" || edge === "end";
    const target = forward ? this.#blocks.after(active.span) : this.#blocks.before(active.span);
    if (target === undefined || !active.atEdge(edge)) {
      return;
    }

    event.preventDefault();
    this.#finish();
    this.#activateAt(target.span.start, forward ? "start" : "end");
  }

  #split(
    active: RichBlock
  ): void {
    const split = active.split(this.#markdown);
    if (split === null) {
      return;
    }

    const { head, tail } = split;
    this.#commit(active, tail === "" ? head : `${head}\n\n${tail}`);
    const at = active.span.start + head.length;
    this.#finish();
    if (tail === "") {
      this.#open(RichBlock.draft(at, this.#caret), "start");
    }
    else {
      this.#activateAt(at + 2, "start");
    }
  }

  #merge(
    active: RichBlock
  ): void {
    const previous = this.#blocks.before(active.span);
    if (previous === undefined) {
      return;
    }

    const { type, raw } = previous.token;
    const start = previous.span.start;
    if (type === "paragraph" || type === "heading") {
      const fromEnd = active.element.textContent?.length ?? 0;
      active.span = active.span.extendedTo(start);
      this.#commit(active, `${raw}${active.inlineMarkdown()}`);
      this.#finish();
      this.#activateAt(start, { fromEnd });
    }
    else if (active.inlineMarkdown().trim() === "") {
      this.#commit(active, "");
      this.#finish();
      this.#activateAt(start, "end");
    }
  }

  #retype(
    type: MarkdownBlockType
  ): void {
    const active = this.#rich();
    if (active === null) {
      return;
    }
    const text = active.retyped(type, this.#markdown);
    if (text === "") {
      return;
    }

    const fromEnd = active.fromEnd() ?? 0;
    this.#commit(active, text);
    const at = active.span.start;
    this.#finish();
    this.#activateAt(at, { fromEnd });
  }

  #openLink(): void {
    if (this.#rich()?.saveSelection() === true) {
      this.#bar.openLink();
    }
  }
}

customElements.define("jolly-markdown", MarkdownView);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-markdown": MarkdownView;
  }
}
