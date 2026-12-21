// Import Third-party Dependencies
import type { Links } from "marked";

// Import Internal Dependencies
import type { PlacedBlock } from "./blocks/BlockSequence.ts";
import { SourceAlignment } from "./blocks/SourceAlignment.ts";
import { topmostElement } from "./blocks/topmostElement.ts";
import {
  VisibleText,
  type TextPoint
} from "./editing/VisibleText.ts";

interface AlignedText {
  readonly visible: VisibleText;
  readonly alignment: SourceAlignment;
}

export class ArticleSource {
  #article: HTMLElement;
  #placed: readonly PlacedBlock[];
  #links: Links;
  #texts = new Map<PlacedBlock, AlignedText>();

  constructor(
    article: HTMLElement,
    placed: readonly PlacedBlock[],
    links: Links
  ) {
    this.#article = article;
    this.#placed = placed;
    this.#links = links;
  }

  offsetAt(
    point: TextPoint
  ): number | null {
    const between = point.node === this.#article;
    const element = between ?
      this.#article.childNodes[point.offset] ?? null :
      topmostElement(this.#article, point.node);
    const placed = this.#placed.find(({ block }) => block.content.element === element);
    if (placed === undefined) {
      const last = this.#placed.at(-1);

      return between && element === null && last !== undefined ?
        last.at + last.block.raw.length :
        null;
    }

    const text = between ? null : this.#text(placed);

    return text === null ?
      placed.at :
      placed.at + text.alignment.sourceAt(text.visible.locate(point) ?? 0);
  }

  pointAt(
    offset: number
  ): TextPoint | null {
    const placed = this.#placed.findLast(({ at, block }) => at <= offset && block.raw !== "") ??
      this.#placed.at(0);
    if (placed === undefined) {
      return null;
    }

    const text = this.#text(placed);
    if (text === null) {
      return {
        node: this.#article,
        offset: Array.from(this.#article.childNodes).indexOf(placed.block.content.element)
      };
    }

    return text.visible.pointAt(text.alignment.visibleAt(offset - placed.at));
  }

  #text(
    placed: PlacedBlock
  ): AlignedText | null {
    const { raw, content } = placed.block;
    if (content.kind === "island") {
      return null;
    }

    let text = this.#texts.get(placed);
    if (text === undefined) {
      const visible = new VisibleText(content.element);
      text = {
        visible,
        alignment: SourceAlignment.between(raw, visible.text, this.#links)
      };
      this.#texts.set(placed, text);
    }

    return text;
  }
}
