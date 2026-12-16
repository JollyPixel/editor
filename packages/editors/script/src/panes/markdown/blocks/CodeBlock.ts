// Import Internal Dependencies
import { highlightFences } from "./highlightFences.ts";
import type { EditableBlock } from "./EditableBlock.ts";

// CONSTANTS
const kFence = /^ {0,3}(`{3,}|~{3,})(.*)/;
const kRuns: Readonly<Record<string, RegExp>> = {
  "`": /`+/g,
  "~": /~+/g
};

export class CodeBlock implements EditableBlock {
  static create(
    language: string
  ): CodeBlock {
    const element = document.createElement("pre");
    element.append(document.createElement("code"));
    const block = new CodeBlock(element);
    block.enableEditing(`\`\`\`${language}`);

    return block;
  }

  readonly kind = "code";
  readonly flows = false;
  readonly writable = true;
  readonly open = false;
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
    const text = CodeBlock.#read(this.element);

    return text.endsWith("\n") ? text.slice(0, -1) : text;
  }

  get empty(): boolean {
    return this.text === "";
  }

  get scattered(): boolean {
    const code = this.#code();

    return this.#content().some((node) => node !== code);
  }

  markdown(
    original = ""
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
    source: string
  ): void {
    this.info = kFence.exec(source)?.[2].trim() ?? "";
    this.gather();
    const field = document.createElement("input");
    field.className = "language";
    field.value = this.language;
    field.placeholder = "language";
    field.spellcheck = false;
    field.contentEditable = "false";
    field.setAttribute("aria-label", "Code language");
    field.addEventListener("input", () => {
      this.language = field.value;
    });
    this.element.append(field);
  }

  gather(): void {
    const known = this.#code();
    const code = known ?? document.createElement("code");
    const content = this.#content();
    const trailed = known !== null && content.at(-1) !== known;
    if (known === null) {
      this.element.prepend(code);
    }
    code.replaceChildren(...content.flatMap(
      (node) => (node === known ? Array.from(known.childNodes) : [node])
    ));
    if (trailed || !CodeBlock.#read(code).endsWith("\n")) {
      code.append("\n");
    }
  }

  insert(
    text: string,
    range: Range
  ): Range | null {
    if (!this.element.contains(range.startContainer) || !this.element.contains(range.endContainer)) {
      return null;
    }

    range.deleteContents();
    const inserted = document.createTextNode(text);
    range.insertNode(inserted);
    const code = this.#code();
    if (code !== null && (!CodeBlock.#read(code).endsWith("\n") || code.lastChild === inserted)) {
      code.append("\n");
    }
    const caret = document.createRange();
    caret.setStart(inserted, inserted.data.length);

    return caret;
  }

  recolor(): void {
    const { text, language } = this;
    const code = this.#code();
    if (code === null) {
      return;
    }

    code.className = language === "" ? "" : `language-${language}`;
    code.textContent = `${text}\n`;
    highlightFences(this.element);
  }

  #code(): HTMLElement | null {
    return this.element.querySelector<HTMLElement>(":scope > code");
  }

  #content(): ChildNode[] {
    return Array.from(this.element.childNodes).filter((node) => !(node instanceof HTMLInputElement));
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
