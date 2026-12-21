// Import Internal Dependencies
import { MarkdownEdit } from "../blocks/MarkdownEdit.ts";
import { readBlock } from "../blocks/readBlock.ts";
import {
  VisibleText,
  type TextPoint
} from "./VisibleText.ts";

export interface SelectionEnds {
  readonly anchor: TextPoint;
  readonly focus: TextPoint;
}

interface SelectionMark {
  readonly text: string;
  readonly anchor: number;
  readonly focus: number;
}

export class ArticleSelection {
  #root: ShadowRoot;
  #article: HTMLElement;
  #last: Range | null = null;

  constructor(
    root: ShadowRoot,
    article: HTMLElement
  ) {
    this.#root = root;
    this.#article = article;
  }

  get range(): Range | null {
    const selection = this.#selection();
    if (selection === null || selection.rangeCount === 0) {
      return null;
    }

    const range = selection.getRangeAt(0);

    return this.#article.contains(range.startContainer) && this.#article.contains(range.endContainer) ?
      range :
      null;
  }

  get ends(): SelectionEnds | null {
    const selection = this.#selection();
    if (
      this.range === null ||
      selection === null ||
      selection.anchorNode === null ||
      selection.focusNode === null
    ) {
      return null;
    }

    return {
      anchor: {
        node: selection.anchorNode,
        offset: selection.anchorOffset
      },
      focus: {
        node: selection.focusNode,
        offset: selection.focusOffset
      }
    };
  }

  get remembered(): Range | null {
    const last = this.#last;

    return last !== null && this.#article.contains(last.commonAncestorContainer) ? last : null;
  }

  remember(): void {
    this.#last = this.range?.cloneRange() ?? this.#last;
  }

  recall(): Range | null {
    const { remembered } = this;
    if (this.#root.activeElement === this.#article && this.range !== null) {
      this.remember();
    }
    else if (remembered !== null) {
      this.select(remembered);
    }

    return this.range;
  }

  select(
    range: Range
  ): void {
    this.#article.focus({ preventScroll: true });
    const selection = this.#selection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    this.#last = range.cloneRange();
  }

  covering(
    range: Range
  ): HTMLElement[] {
    const covered = Array.from(this.#article.children)
      .filter((element) => element instanceof HTMLElement)
      .filter((element) => range.intersectsNode(element));
    const last = covered.at(-1);
    if (last !== undefined && covered.length > 1 && readBlock(last).flows) {
      const inLast = range.cloneRange();
      inLast.setStart(last, 0);
      if (inLast.toString() === "") {
        covered.pop();
      }
    }

    return covered;
  }

  placeIn(
    element: HTMLElement,
    at = 0
  ): void {
    const { node, offset } = new VisibleText(element).pointAt(at);
    const range = document.createRange();
    range.setStart(node, offset);
    this.select(range);
  }

  keepThrough(
    change: () => void
  ): void {
    const mark = this.#mark();
    const before = this.#selection();
    const anchorNode = before?.anchorNode ?? null;
    const focusNode = before?.focusNode ?? null;
    change();
    const selection = this.#selection();
    if (
      mark === null ||
      selection === null ||
      (this.range !== null && selection.anchorNode === anchorNode && selection.focusNode === focusNode)
    ) {
      return;
    }

    const visible = new VisibleText(this.#article);
    const edit = MarkdownEdit.between(mark.text, visible.text);
    const anchor = visible.pointAt(edit.mapPosition(mark.anchor));
    const focus = visible.pointAt(edit.mapPosition(mark.focus));
    this.#article.focus({ preventScroll: true });
    selection.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
    this.remember();
  }

  #mark(): SelectionMark | null {
    const { ends } = this;
    if (ends === null || this.#root.activeElement !== this.#article) {
      return null;
    }

    const visible = new VisibleText(this.#article);
    const anchor = visible.locate(ends.anchor);
    const focus = visible.locate(ends.focus);

    return anchor === null || focus === null ?
      null :
      {
        text: visible.text,
        anchor,
        focus
      };
  }

  #selection(): Selection | null {
    const shadowSelection: unknown = Reflect.get(this.#root, "getSelection");
    const selection: Selection | null = typeof shadowSelection === "function" ?
      shadowSelection.call(this.#root) :
      document.getSelection();

    return selection;
  }
}
