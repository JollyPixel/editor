// Import Internal Dependencies
import { CODE_APPEARANCE } from "../../appearance/codeStyles.ts";
import { CODE_TOKEN_COLORS } from "../../syntax/tokens.ts";
import { PEER_MARK_STYLES } from "../peerMarkStyles.ts";
import {
  ArticleMarks,
  type ArticleMark
} from "./ArticleMarks.ts";
import {
  ArticleScroll,
  type BlockBox
} from "./ArticleScroll.ts";
import { ArticleSource } from "./ArticleSource.ts";
import { EditingSession } from "./editing/EditingSession.ts";
import { MARKDOWN_STYLES } from "./editing/markdownStyles.ts";
import { MarkdownBlocks } from "./blocks/MarkdownBlocks.ts";

export class MarkdownView extends HTMLElement {
  #root = this.attachShadow({ mode: "open" });
  #article = document.createElement("article");
  #blocks = new MarkdownBlocks(this.#article, { editable: false });
  #session: EditingSession | null = null;
  #marks = new ArticleMarks({
    host: this,
    article: this.#article,
    source: () => this.#source()
  });

  constructor() {
    super();
    const style = document.createElement("style");
    style.textContent = [
      CODE_APPEARANCE.cssText,
      CODE_TOKEN_COLORS.cssText,
      MARKDOWN_STYLES,
      PEER_MARK_STYLES.cssText
    ].join("\n");
    this.#article.part.add("article");
    this.#root.append(style, this.#article, this.#marks.layer);
    this.addEventListener("markdown-edit", () => this.#marks.schedule());
  }

  connectedCallback(): void {
    this.#updateSession();
    this.#marks.watch();
  }

  disconnectedCallback(): void {
    this.#updateSession();
    this.#marks.unwatch();
  }

  get markdown(): string {
    return this.#blocks.markdown;
  }

  set markdown(
    value: string
  ) {
    if (value !== this.#blocks.markdown) {
      (this.#session ?? this.#blocks).render(value);
      this.#marks.schedule();
    }
  }

  get marks(): readonly ArticleMark[] {
    return this.#marks.marks;
  }

  set marks(
    value: readonly ArticleMark[]
  ) {
    this.#marks.show(value);
  }

  revealSource(
    offset: number
  ): void {
    this.#marks.reveal(offset);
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

  #source(): ArticleSource {
    return new ArticleSource(this.#article, this.#blocks.placed, this.#blocks.links);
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
        blocks: this.#blocks,
        source: () => this.#source()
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
