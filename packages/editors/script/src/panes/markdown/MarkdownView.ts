// Import Internal Dependencies
import { CODE_TOKEN_COLORS } from "../../syntax/tokens.ts";
import {
  ArticleScroll,
  type BlockBox
} from "./ArticleScroll.ts";
import { EditingSession } from "./editing/EditingSession.ts";
import { MARKDOWN_STYLES } from "./editing/markdownStyles.ts";
import { MarkdownBlocks } from "./blocks/MarkdownBlocks.ts";

export class MarkdownView extends HTMLElement {
  #root = this.attachShadow({ mode: "open" });
  #article = document.createElement("article");
  #blocks = new MarkdownBlocks(this.#article, { editable: false });
  #session: EditingSession | null = null;

  constructor() {
    super();
    const style = document.createElement("style");
    style.textContent = CODE_TOKEN_COLORS.cssText + MARKDOWN_STYLES;
    this.#article.part.add("article");
    this.#root.append(style, this.#article);
  }

  connectedCallback(): void {
    this.#updateSession();
  }

  disconnectedCallback(): void {
    this.#updateSession();
  }

  get markdown(): string {
    return this.#blocks.markdown;
  }

  set markdown(
    value: string
  ) {
    if (value !== this.#blocks.markdown) {
      (this.#session ?? this.#blocks).render(value);
    }
  }

  get editable(): boolean {
    return this.hasAttribute("editable");
  }

  set editable(
    value: boolean
  ) {
    this.toggleAttribute("editable", value);
    this.#updateSession();
  }

  get articleScroll(): ArticleScroll {
    return ArticleScroll.reading(this.#boxes());
  }

  set articleScroll(
    value: ArticleScroll
  ) {
    this.scrollTop += value.distance(this.#boxes());
  }

  #boxes(): BlockBox[] {
    const toolbar = this.#root.querySelector("jolly-markdown-toolbar");
    const line = this.getBoundingClientRect().top +
      (toolbar?.getBoundingClientRect().height ?? 0);

    return Array.from(this.#article.children, (block) => {
      const { top, height } = block.getBoundingClientRect();

      return {
        top: top - line,
        height
      };
    });
  }

  #updateSession(): void {
    const editing = this.editable && this.isConnected;
    if (editing === (this.#session !== null)) {
      return;
    }

    this.#session?.dispose();
    this.#blocks.dispose();
    const { markdown } = this.#blocks;
    this.#blocks = new MarkdownBlocks(this.#article, { editable: editing });
    this.#blocks.render(markdown);
    this.#session = editing ?
      new EditingSession({
        view: this,
        root: this.#root,
        article: this.#article,
        blocks: this.#blocks
      }) :
      null;
  }
}

customElements.define("jolly-markdown", MarkdownView);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-markdown": MarkdownView;
  }
}
