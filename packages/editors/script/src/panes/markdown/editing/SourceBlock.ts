// Import Internal Dependencies
import type { MarkdownSpan } from "./MarkdownSpan.ts";
import type {
  CaretEdge,
  CaretPlacement,
  ShadowCaret
} from "./ShadowCaret.ts";

export class SourceBlock {
  readonly element: HTMLTextAreaElement;
  span: MarkdownSpan;

  #caret: ShadowCaret;

  constructor(
    raw: string,
    span: MarkdownSpan,
    caret: ShadowCaret
  ) {
    this.element = document.createElement("textarea");
    this.element.className = "source";
    this.element.value = raw;
    this.element.spellcheck = false;
    this.element.setAttribute("aria-label", "Markdown source");
    this.span = span;
    this.#caret = caret;
  }

  serialize(): string {
    return this.element.value;
  }

  focus(
    placement: CaretPlacement
  ): void {
    const offset = this.#offset(placement);
    this.element.focus({ preventScroll: true });
    this.element.setSelectionRange(offset, offset);
  }

  fromEnd(): number {
    return this.element.value.length - this.element.selectionStart;
  }

  atEdge(
    edge: CaretEdge
  ): boolean {
    const { selectionStart, selectionEnd, value } = this.element;
    if (selectionStart !== selectionEnd) {
      return false;
    }

    switch (edge) {
      case "start":
        return selectionStart === 0;
      case "end":
        return selectionEnd === value.length;
      case "up":
        return !value.slice(0, selectionStart).includes("\n");
      case "down":
        return !value.slice(selectionEnd).includes("\n");
    }
  }

  #offset(
    placement: CaretPlacement
  ): number {
    const { length } = this.element.value;
    if (placement === "start") {
      return 0;
    }
    if (placement === "end") {
      return length;
    }
    if ("fromEnd" in placement) {
      return Math.max(0, length - placement.fromEnd);
    }

    const position = this.#caret.pointAt(placement);

    return position?.offsetNode === this.element ? position.offset : length;
  }
}
