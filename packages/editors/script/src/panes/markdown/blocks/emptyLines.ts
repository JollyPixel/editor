// Import Internal Dependencies
import { LINE_TAGS } from "./blockTags.ts";

// CONSTANTS
const kEmptyLines = Array.from(LINE_TAGS, (tag) => `${tag.toLowerCase()}:empty`).join(", ");

export function createDraft(): HTMLElement {
  const paragraph = document.createElement("p");
  paragraph.append(document.createElement("br"));

  return paragraph;
}

export function fillEmptyLines(
  element: Element
): void {
  if (element.tagName === "BLOCKQUOTE" && element.childElementCount === 0) {
    element.replaceChildren(document.createElement("p"));
  }
  for (const line of [element, ...element.querySelectorAll(kEmptyLines)]) {
    if (line.matches(kEmptyLines)) {
      line.append(document.createElement("br"));
    }
  }
}
