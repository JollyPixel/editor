// Import Internal Dependencies
import type { EditableBlock } from "./EditableBlock.ts";

// CONSTANTS
const kIslandClass = "island";
const kSourceClass = "source";
const kEditClass = "edit-source";

export class Island implements EditableBlock {
  static wrap(
    nodes: Iterable<Node>
  ): HTMLElement {
    const element = document.createElement("div");
    element.className = kIslandClass;
    element.append(...nodes);

    return element;
  }

  static holds(
    element: Element
  ): boolean {
    return element.classList.contains(kIslandClass);
  }

  static opensSource(
    target: EventTarget | undefined
  ): boolean {
    return target instanceof HTMLElement && target.classList.contains(kEditClass);
  }

  readonly kind = "island";
  readonly flows = false;
  readonly writable = true;
  readonly empty = false;
  readonly element: HTMLElement;

  constructor(
    element: HTMLElement
  ) {
    this.element = element;
  }

  get open(): boolean {
    return this.#field() !== null;
  }

  get source(): string {
    const source = this.#field()?.value ?? this.element.dataset.source;
    if (source === undefined) {
      throw new Error("Island.source: the island was not enabled for editing.");
    }

    return source;
  }

  enableEditing(
    source: string
  ): void {
    this.element.contentEditable = "false";
    this.element.dataset.source = source;
    if (this.element.querySelector(":scope > :not(hr)") === null) {
      return;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = kEditClass;
    button.textContent = "Edit source";
    this.element.append(button);
  }

  insert(): null {
    return null;
  }

  markdown(): string {
    return this.source;
  }

  openSource(): void {
    if (this.element.querySelector(`:scope > .${kEditClass}`) === null) {
      return;
    }

    const field = document.createElement("textarea");
    field.className = kSourceClass;
    field.value = this.source;
    field.spellcheck = false;
    field.setAttribute("aria-label", "Markdown source");
    this.element.replaceChildren(field);
    field.focus({ preventScroll: true });
  }

  #field(): HTMLTextAreaElement | null {
    return this.element.querySelector<HTMLTextAreaElement>(`:scope > textarea.${kSourceClass}`);
  }
}
