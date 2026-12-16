// Import Internal Dependencies
import { LINE_TAGS } from "../blocks/blockTags.ts";
import { closestElement } from "./closestElement.ts";

// CONSTANTS
const kLines = Array.from(LINE_TAGS).join(", ").toLowerCase();

export function toggleInlineCode(
  article: HTMLElement,
  range: Range
): void {
  const code = closestElement(range.startContainer, "code");
  if (code !== null) {
    code.replaceWith(code.textContent ?? "");

    return;
  }
  if (range.collapsed) {
    return;
  }

  const lines = Array.from(article.querySelectorAll(kLines))
    .filter((line) => range.intersectsNode(line) && line.querySelector(":scope > p") === null)
    .map((line) => {
      const covered = document.createRange();
      covered.selectNodeContents(line);
      const nested = line.querySelector(":scope > ul, :scope > ol");
      if (nested !== null) {
        covered.setEndBefore(nested);
      }
      if (range.compareBoundaryPoints(Range.START_TO_START, covered) > 0) {
        covered.setStart(range.startContainer, range.startOffset);
      }
      if (range.compareBoundaryPoints(Range.END_TO_END, covered) < 0) {
        covered.setEnd(range.endContainer, range.endOffset);
      }

      return covered;
    });
  for (const line of lines) {
    const text = line.toString();
    if (text.trim() !== "") {
      const element = document.createElement("code");
      element.textContent = text;
      line.deleteContents();
      line.insertNode(element);
    }
  }
}
