// Import Third-party Dependencies
import {
  css,
  html,
  type TemplateResult
} from "lit";
import { styleMap } from "lit/directives/style-map.js";

// Import Internal Dependencies
import type { CodeView } from "./codeDecorations.ts";

export const GUTTER_STYLES = css`
  .gutter {
    position: sticky;
    left: 0;
    z-index: 2;
    flex: none;
    width: 6ch;
    color: var(--jolly-text-muted);
    background: var(--code-background);
    text-align: end;
    user-select: none;
  }

  .number {
    position: absolute;
    right: 1ch;
    height: var(--script-line-height);
  }

  .number.current {
    color: var(--jolly-text);
  }
`;

export function renderGutter(
  { layout, visible, currentLine, problems }: CodeView
): TemplateResult {
  return html`
    <div class="gutter" aria-hidden="true">
      ${visible.map((line) => {
        const current = line === currentLine ? "current" : "";
        const severity = problems.lineSeverity(layout.lines, line) ?? "";

        return html`
          <div
            class="number ${current} ${severity}"
            style=${styleMap({ top: layout.top(line) })}
          >${line + 1}</div>
        `;
      })}
    </div>
  `;
}
