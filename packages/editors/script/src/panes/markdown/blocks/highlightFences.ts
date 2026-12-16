// Import Internal Dependencies
import {
  highlight,
  languageNamed
} from "../../../syntax/highlight.ts";
import { tokenClass } from "../../../syntax/tokens.ts";

// CONSTANTS
const kFenceLanguage = /(?:^|\s)language-(\S+)/;

export function highlightFences(
  root: ParentNode
): void {
  for (const code of root.querySelectorAll("pre > code")) {
    const name = kFenceLanguage.exec(code.className)?.[1];
    const language = name === undefined ? undefined : languageNamed(name);
    if (language === undefined || code.childElementCount > 0) {
      continue;
    }

    const colored = document.createDocumentFragment();
    for (const line of highlight(code.textContent ?? "", language)) {
      if (line.index > 0) {
        colored.append("\n");
      }
      for (const token of line.tokens) {
        const className = tokenClass(token);
        if (className === null) {
          colored.append(token.value);
          continue;
        }

        const span = document.createElement("span");
        span.className = className;
        span.textContent = token.value;
        colored.append(span);
      }
    }
    colored.normalize();
    code.replaceChildren(colored);
  }
}
