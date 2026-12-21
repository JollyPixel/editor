// Import Internal Dependencies
import { ScriptCaret } from "../../text/ScriptCaret.ts";
import type { ArticleSource } from "./ArticleSource.ts";
import type { TextPoint } from "./editing/VisibleText.ts";

export interface ArticleMark {
  readonly label: string;
  readonly color: string;
  readonly anchor: number;
  readonly head: number;
}

export interface ArticleMarksOptions {
  host: HTMLElement;
  article: HTMLElement;
  source: () => ArticleSource;
}

interface MarkBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export class ArticleMarks {
  readonly layer = document.createElement("div");

  #host: HTMLElement;
  #article: HTMLElement;
  #source: () => ArticleSource;
  #marks: readonly ArticleMark[] = [];
  #frame: number | null = null;
  #resized = new ResizeObserver(() => this.schedule());

  constructor(
    options: ArticleMarksOptions
  ) {
    this.#host = options.host;
    this.#article = options.article;
    this.#source = options.source;
    this.layer.className = "marks";
    this.layer.ariaHidden = "true";
  }

  get marks(): readonly ArticleMark[] {
    return this.#marks;
  }

  show(
    marks: Iterable<ArticleMark>
  ): void {
    this.#marks = [...marks];
    this.schedule();
  }

  watch(): void {
    this.#resized.observe(this.#host);
    this.#resized.observe(this.#article);
  }

  unwatch(): void {
    this.#resized.disconnect();
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
      this.#frame = null;
    }
  }

  schedule(): void {
    if (this.#marks.length === 0 && this.layer.childElementCount === 0) {
      return;
    }

    this.#frame ??= requestAnimationFrame(() => {
      this.#frame = null;
      this.#draw();
    });
  }

  reveal(
    offset: number
  ): void {
    const point = this.#source().pointAt(offset);
    if (point === null) {
      return;
    }

    const { top, height } = this.#box(point);
    this.#host.scrollTop = top + (height / 2) - (this.#host.clientHeight / 2);
  }

  #box(
    point: TextPoint
  ): MarkBox {
    const range = document.createRange();
    range.setStart(point.node, point.offset);
    const holder = point.node instanceof Element ? point.node : point.node.parentElement;
    const child = point.node.childNodes[point.offset];
    const rect = Array.from(range.getClientRects()).at(0) ??
      (child instanceof Element ? child : holder)?.getBoundingClientRect() ??
      range.getBoundingClientRect();

    return this.#placed(rect);
  }

  #draw(): void {
    const source = this.#source();
    const drawn: HTMLElement[] = [];
    for (const mark of this.#marks) {
      const anchor = source.pointAt(mark.anchor);
      const head = source.pointAt(mark.head);
      if (anchor === null || head === null) {
        continue;
      }

      const caret = new ScriptCaret(mark.anchor, mark.head);
      if (!caret.collapsed) {
        const [from, to] = caret.backward ? [head, anchor] : [anchor, head];
        const range = document.createRange();
        range.setStart(from.node, from.offset);
        range.setEnd(to.node, to.offset);
        for (const rect of ArticleMarks.#textRects(range)) {
          const selection = this.#element("selection", this.#placed(rect));
          selection.style.background = mark.color;
          drawn.push(selection);
        }
      }

      const { left, top, height } = this.#box(head);
      const line = this.#element("caret", { left, top, width: 0, height });
      line.style.borderColor = mark.color;
      const label = document.createElement("span");
      label.textContent = mark.label;
      label.style.background = mark.color;
      line.append(label);
      drawn.push(line);
    }
    this.layer.replaceChildren(...drawn);
  }

  #placed(
    rect: DOMRect
  ): MarkBox {
    const origin = this.#host.getBoundingClientRect();

    return {
      left: rect.left - origin.left - this.#host.clientLeft + this.#host.scrollLeft,
      top: rect.top - origin.top - this.#host.clientTop + this.#host.scrollTop,
      width: rect.width,
      height: rect.height
    };
  }

  #element(
    className: string,
    box: MarkBox
  ): HTMLElement {
    const element = document.createElement("div");
    element.className = className;
    element.style.left = `${box.left}px`;
    element.style.top = `${box.top}px`;
    element.style.width = `${box.width}px`;
    element.style.height = `${box.height}px`;

    return element;
  }

  static #textRects(
    range: Range
  ): DOMRect[] {
    const root = range.commonAncestorContainer;
    const texts: Node[] = [];
    if (root instanceof Text) {
      texts.push(root);
    }
    else {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if (range.intersectsNode(node)) {
          texts.push(node);
        }
      }
    }

    return texts.flatMap((node) => {
      const part = document.createRange();
      part.selectNodeContents(node);
      if (node === range.startContainer) {
        part.setStart(node, range.startOffset);
      }
      if (node === range.endContainer) {
        part.setEnd(node, range.endOffset);
      }

      return Array.from(part.getClientRects());
    });
  }
}
