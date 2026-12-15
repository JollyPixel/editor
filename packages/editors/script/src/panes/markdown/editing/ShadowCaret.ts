export type CaretEdge = "up" | "down" | "start" | "end";

export interface PointerCaret {
  readonly x: number;
  readonly y: number;
}

export type CaretPlacement = "start" | "end" | { readonly fromEnd: number; } | PointerCaret;

export class ShadowCaret {
  #root: ShadowRoot;

  constructor(
    root: ShadowRoot
  ) {
    this.#root = root;
  }

  pointAt(
    pointer: PointerCaret
  ): CaretPosition | null {
    return "caretPositionFromPoint" in document ?
      document.caretPositionFromPoint(pointer.x, pointer.y, { shadowRoots: [this.#root] }) :
      null;
  }

  position(
    element: HTMLElement,
    placement: CaretPlacement
  ): void {
    if (placement === "start") {
      this.place(element, 0);
    }
    else if (placement === "end") {
      this.placeFromEnd(element, 0);
    }
    else if ("fromEnd" in placement) {
      this.placeFromEnd(element, placement.fromEnd);
    }
    else if (!this.#placeAt(element, placement)) {
      this.placeFromEnd(element, 0);
    }
  }

  range(
    within: Node
  ): Range | null {
    const selection = this.#selection();
    if (selection === null || selection.rangeCount === 0) {
      return null;
    }

    const range = selection.getRangeAt(0);

    return within.contains(range.startContainer) && within.contains(range.endContainer) ? range : null;
  }

  fromEnd(
    element: HTMLElement
  ): number | null {
    const offset = this.#offsetIn(element);

    return offset === null ? null : ShadowCaret.#textLength(element) - offset;
  }

  place(
    element: HTMLElement,
    offset: number
  ): void {
    element.focus({ preventScroll: true });
    const selection = this.#selection();
    if (selection === null) {
      return;
    }

    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let remaining = Math.max(0, offset);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        selection.collapse(node, remaining);

        return;
      }
      remaining -= length;
    }
    selection.collapse(element, element.childNodes.length);
  }

  placeFromEnd(
    element: HTMLElement,
    fromEnd: number
  ): void {
    this.place(element, ShadowCaret.#textLength(element) - fromEnd);
  }

  restore(
    element: HTMLElement,
    range: Range
  ): void {
    element.focus({ preventScroll: true });
    const selection = this.#selection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  atEdge(
    element: HTMLElement,
    edge: CaretEdge
  ): boolean {
    const range = this.range(element);
    if (range === null || !range.collapsed) {
      return false;
    }

    const offset = this.#offsetIn(element) ?? 0;
    const length = ShadowCaret.#textLength(element);
    if (edge === "start") {
      return offset === 0;
    }
    if (edge === "end") {
      return offset === length;
    }

    const caret = range.getBoundingClientRect();
    if (caret.height === 0) {
      return edge === "up" ? offset === 0 : offset === length;
    }
    const box = element.getBoundingClientRect();

    return edge === "up" ?
      caret.top - box.top < caret.height :
      box.bottom - caret.bottom < caret.height;
  }

  #placeAt(
    element: HTMLElement,
    pointer: PointerCaret
  ): boolean {
    const position = this.pointAt(pointer);
    const selection = this.#selection();
    if (position === null || selection === null || !element.contains(position.offsetNode)) {
      return false;
    }

    element.focus({ preventScroll: true });
    selection.collapse(position.offsetNode, position.offset);

    return true;
  }

  #offsetIn(
    element: HTMLElement
  ): number | null {
    const range = this.range(element);
    if (range === null) {
      return null;
    }

    const before = document.createRange();
    before.setStart(element, 0);
    before.setEnd(range.startContainer, range.startOffset);

    return before.toString().length;
  }

  #selection(): Selection | null {
    const shadowSelection: unknown = Reflect.get(this.#root, "getSelection");
    const selection: Selection | null = typeof shadowSelection === "function" ?
      shadowSelection.call(this.#root) :
      document.getSelection();

    return selection;
  }

  static #textLength(
    element: HTMLElement
  ): number {
    return element.textContent?.length ?? 0;
  }
}
