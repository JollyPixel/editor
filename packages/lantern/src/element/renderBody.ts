// Import Third-party Dependencies
import {
  html,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import {
  parseBody,
  type BodySpan
} from "../tour/parseBody.ts";
import type { TourKeys } from "../tour/TourKeys.ts";

export function renderBody(
  body: string,
  keys: TourKeys | null = null
): TemplateResult[] {
  return parseBody(body, keys).map(
    (paragraph) => html`<p>${paragraph.map(renderSpan)}</p>`
  );
}

function renderSpan(
  span: BodySpan
): TemplateResult | string {
  switch (span.kind) {
    case "kbd":
      return html`<kbd>${span.text}</kbd>`;
    case "unbound":
      return html`<kbd class="unbound">${span.text}</kbd>`;
    default:
      return span.text;
  }
}
