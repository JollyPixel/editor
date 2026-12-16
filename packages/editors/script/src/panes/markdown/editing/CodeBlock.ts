// Import Internal Dependencies
import { highlightFences } from "../highlightFences.ts";

// CONSTANTS
const kFence = /^ {0,3}(`{3,}|~{3,})/;
const kRuns: Readonly<Record<string, RegExp>> = {
  "`": /`+/g,
  "~": /~+/g
};

export class CodeBlock {
  static holds(
    element: Element
  ): boolean {
    return element.tagName === "PRE";
  }

  static create(
    language: string
  ): CodeBlock {
    const element = document.createElement("pre");
    element.append(document.createElement("code"));
    const block = new CodeBlock(element);
    block.enableEditing(language);

    return block;
  }

  readonly element: HTMLElement;

  constructor(
    element: HTMLElement
  ) {
    this.element = element;
  }

  get info(): string {
    return this.element.dataset.info ?? "";
  }

  set info(
    value: string
  ) {
    if (value === "") {
      delete this.element.dataset.info;
    }
    else {
      this.element.dataset.info = value;
    }
  }

  get language(): string {
    return this.info.split(/\s/, 1)[0];
  }

  set language(
    value: string
  ) {
    this.info = `${value.replace(/[\s`~]/g, "")}${this.info.slice(this.language.length)}`;
  }

  get text(): string {
    const text = CodeBlock.#read(this.#code());

    return text.endsWith("\n") ? text.slice(0, -1) : text;
  }

  markdown(
    original: string
  ): string {
    const { text } = this;
    const opening = kFence.exec(original)?.[1] ?? "```";
    const longest = Math.max(0, ...Array.from(text.matchAll(kRuns[opening[0]]), ([run]) => run.length));
    const fence = opening[0].repeat(Math.max(opening.length, longest < 3 ? 3 : longest + 1));

    return text === "" ?
      `${fence}${this.info}\n${fence}` :
      `${fence}${this.info}\n${text}\n${fence}`;
  }

  enableEditing(
    info: string
  ): void {
    this.info = info;
    const code = this.#code();
    if (!code.textContent?.endsWith("\n")) {
      code.append("\n");
    }
    const field = document.createElement("input");
    field.className = "language";
    field.value = this.language;
    field.placeholder = "language";
    field.spellcheck = false;
    field.contentEditable = "false";
    field.setAttribute("aria-label", "Code language");
    this.element.append(field);
  }

  insert(
    text: string,
    range: Range
  ): Range {
    const code = this.#code();
    range.deleteContents();
    const inserted = document.createTextNode(text);
    range.insertNode(inserted);
    if (!CodeBlock.#read(code).endsWith("\n") || code.lastChild === inserted) {
      code.append("\n");
    }
    const caret = document.createRange();
    caret.setStart(inserted, inserted.data.length);

    return caret;
  }

  recolor(): void {
    const code = this.#code();
    const { text, language } = this;
    code.className = language === "" ? "" : `language-${language}`;
    code.textContent = `${text}\n`;
    highlightFences(this.element);
  }

  #code(): Element {
    return this.element.querySelector("code") ?? this.element;
  }

  static #read(
    node: Node
  ): string {
    if (node instanceof Text) {
      return node.data;
    }
    if (node instanceof HTMLBRElement) {
      return "\n";
    }

    return Array.from(node.childNodes, (child) => CodeBlock.#read(child)).join("");
  }
}
