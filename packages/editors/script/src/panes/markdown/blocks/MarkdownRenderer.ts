// Import Third-party Dependencies
import DOMPurify from "dompurify";
import {
  marked,
  type Token,
  type TokensList
} from "marked";

// Import Internal Dependencies
import { highlightFences } from "./highlightFences.ts";

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A" && node.hasAttribute("href")) {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

export class MarkdownRenderer {
  static page(
    tokens: TokensList
  ): DocumentFragment {
    return MarkdownRenderer.#sanitize(marked.parser(tokens));
  }

  static blocks(
    tokens: readonly Token[],
    links: TokensList["links"]
  ): Element[] {
    if (tokens.length === 0) {
      return [];
    }

    return Array.from(MarkdownRenderer.#sanitize(tokens.map(
      (token) => `<div>${marked.parser(Object.assign([token], { links }))}</div>`
    ).join("")).children);
  }

  static #sanitize(
    html: string
  ): DocumentFragment {
    const fragment = DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true
    });
    if (fragment === null) {
      throw new Error("DOMPurify did not return a document fragment");
    }
    highlightFences(fragment);

    return fragment;
  }
}
