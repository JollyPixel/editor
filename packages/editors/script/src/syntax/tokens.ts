// Import Third-party Dependencies
import {
  css,
  html,
  type TemplateResult
} from "lit";
import type { ParsedToken } from "sugar-high/core";

// CONSTANTS
const kPlainTokens = new Set<ParsedToken["type"]>([
  "identifier",
  "sign",
  "space",
  "break"
]);

export const CODE_TOKEN_COLORS = css`
  .token-keyword {
    color: var(--code-keyword);
  }

  .token-string {
    color: var(--code-string);
  }

  .token-comment {
    color: var(--code-comment);
  }

  .token-class {
    color: var(--code-class);
  }

  .token-property {
    color: var(--code-property);
  }

  .token-entity {
    color: var(--code-entity);
  }

  .token-jsxliterals {
    color: var(--code-jsxliterals);
  }
`;

export function tokenClass(
  token: ParsedToken
): string | null {
  return kPlainTokens.has(token.type) ? null : `token-${token.type}`;
}

export function tokenSpan(
  token: ParsedToken
): TemplateResult | string {
  const name = tokenClass(token);

  return name === null ?
    token.value :
    html`<span class=${name}>${token.value}</span>`;
}
