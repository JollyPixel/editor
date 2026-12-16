// Import Internal Dependencies
import {
  LINE_TAGS,
  LIST_TAGS
} from "../blocks/blockTags.ts";

export interface TextPoint {
  readonly node: Node;
  readonly offset: number;
}

interface TextStop extends TextPoint {
  readonly start: number;
  readonly length: number;
}

interface TextExtent {
  readonly start: number;
  readonly end: number;
}

// CONSTANTS
const kLineTags = new Set([...LINE_TAGS, "PRE", "DIV"]);
const kContainerTags = new Set([...LIST_TAGS, "ARTICLE", "BLOCKQUOTE"]);

export class VisibleText {
  readonly root: Node;

  #text = "";
  #stops: TextStop[] = [];
  #extents = new Map<Node, TextExtent>();

  constructor(
    root: Node
  ) {
    this.root = root;
    this.#visitChildren(root);
    this.#extents.set(root, {
      start: 0,
      end: this.#text.length
    });
  }

  get text(): string {
    return this.#text;
  }

  locate(
    point: TextPoint
  ): number | null {
    const child = point.node instanceof Text ? undefined : point.node.childNodes[point.offset];
    if (child !== undefined) {
      return this.#extents.get(child)?.start ?? null;
    }

    const extent = this.#extents.get(point.node);
    if (extent === undefined) {
      return null;
    }

    return point.node instanceof Text ?
      Math.min(extent.start + point.offset, extent.end) :
      extent.end;
  }

  pointAt(
    offset: number
  ): TextPoint {
    const text = this.#stops.find((candidate) => (
      candidate.length > 0 &&
      candidate.start <= offset &&
      offset <= candidate.start + candidate.length
    ));
    const stop = text ??
      this.#stops.findLast((candidate) => candidate.start <= offset) ??
      this.#stops.at(0);
    if (stop === undefined) {
      return {
        node: this.root,
        offset: 0
      };
    }

    return {
      node: stop.node,
      offset: stop.offset + Math.min(stop.length, Math.max(0, offset - stop.start))
    };
  }

  #visitChildren(
    parent: Node
  ): void {
    parent.childNodes.forEach((child, index) => this.#visit(child, index));
  }

  #visit(
    node: Node,
    index: number
  ): void {
    if (node instanceof Text) {
      this.#visitText(node);

      return;
    }
    if (!(node instanceof HTMLElement) || node instanceof HTMLInputElement) {
      return;
    }

    const opaque = node.getAttribute("contenteditable") === "false";
    const firstInItem = node.parentNode instanceof HTMLLIElement && node.previousElementSibling === null;
    if (opaque || (kLineTags.has(node.tagName) && !firstInItem)) {
      this.#text += "\n";
    }
    const start = this.#text.length;
    if (kLineTags.has(node.tagName)) {
      this.#stop(node, 0, 0);
    }
    if (node instanceof HTMLBRElement) {
      if (node.nextSibling !== null && node.parentNode !== null) {
        this.#text += "\n";
        this.#stop(node.parentNode, index + 1, 0);
      }
    }
    else if (!opaque) {
      this.#visitChildren(node);
    }
    this.#extents.set(node, {
      start,
      end: this.#text.length
    });
  }

  #visitText(
    node: Text
  ): void {
    const start = this.#text.length;
    const layout = kContainerTags.has(node.parentElement?.tagName ?? "") && node.data.trim() === "";
    if (!layout) {
      this.#stop(node, 0, node.data.length);
      this.#text += node.data;
    }
    this.#extents.set(node, {
      start,
      end: this.#text.length
    });
  }

  #stop(
    node: Node,
    offset: number,
    length: number
  ): void {
    this.#stops.push({
      node,
      offset,
      start: this.#text.length,
      length
    });
  }
}
