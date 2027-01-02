// Import Third-party Dependencies
import {
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { styleMap } from "lit/directives/style-map.js";

// Import Internal Dependencies
import type { CodeProblems } from "../../language/CodeProblems.ts";
import type { CodePreferences } from "../../preferences.ts";
import type { LineRange } from "../../text/LineRange.ts";
import type { CodeLayout } from "./CodeViewport.ts";

export interface CodeView {
  readonly layout: CodeLayout;
  readonly visible: LineRange;
  readonly currentLine: number | null;
  readonly preferences: CodePreferences;
  readonly problems: CodeProblems;
}

// CONSTANTS
const kMessageGap = 3;

export const DECORATION_STYLES = css`
  .active-line,
  .guides {
    position: absolute;
    left: 0;
    height: var(--script-line-height);
  }

  .active-line {
    right: 0;
    background: color-mix(in srgb, var(--jolly-text) 6%, transparent);
  }

  .guides {
    background-image: repeating-linear-gradient(
      to right,
      color-mix(in srgb, var(--jolly-text) 18%, transparent) 0 1px,
      transparent 1px var(--script-indent)
    );
  }

  .ruler {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(
        color-mix(in srgb, var(--jolly-text) 15%, transparent) 0 100%
      ) no-repeat var(--script-ruler) 0 / 1px 100%;
  }

  .whitespace {
    color: color-mix(in srgb, var(--jolly-text) 30%, transparent);
  }

  .line-problem {
    position: absolute;
    right: 0;
    height: var(--script-line-height);
    overflow: hidden;
    color: var(--code-warning);
    opacity: 0.85;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .line-problem.error {
    color: var(--code-error);
  }
`;

export function renderBackdrop(
  { layout, visible, currentLine, preferences }: CodeView
): TemplateResult {
  const { activeLine, ruler, indentGuides } = preferences;

  return html`
    ${activeLine && currentLine !== null ?
      html`<div class="active-line" style=${styleMap({ top: layout.top(currentLine) })}></div>` :
      nothing}
    ${ruler === "off" ?
      nothing :
      html`<div class="ruler" style=${styleMap({ "--script-ruler": `${ruler}ch` })}></div>`}
    ${indentGuides ? visible.map((line) => renderGuides(layout, line)) : nothing}
  `;
}

export function renderAnnotations(
  { layout, visible, preferences, problems }: CodeView
): TemplateResult {
  const { whitespace, problemMessages } = preferences;

  return html`
    ${whitespace ? visible.map((line) => renderWhitespace(layout, line)) : nothing}
    ${problemMessages ? visible.map((line) => renderLineProblem(layout, line, problems)) : nothing}
  `;
}

function renderGuides(
  layout: CodeLayout,
  line: number
): TemplateResult | typeof nothing {
  const { lines } = layout;
  const width = lines.guideWidth(line);
  const { indentStyle, indentSize, tabWidth } = lines.format;

  return width === 0 ? nothing : html`
    <div
      class="guides"
      style=${styleMap({
        top: layout.top(line),
        width: `${width}ch`,
        "--script-indent": `${indentStyle === "tab" ? tabWidth : indentSize}ch`
      })}
    ></div>
  `;
}

function renderWhitespace(
  layout: CodeLayout,
  line: number
): TemplateResult {
  const { lines } = layout;

  return html`
    <div
      class="line whitespace"
      style=${styleMap({ top: layout.top(line) })}
    >${lines.whitespaceMarks(line)}</div>
  `;
}

function renderLineProblem(
  layout: CodeLayout,
  line: number,
  problems: CodeProblems
): TemplateResult | typeof nothing {
  const { lines } = layout;
  const problem = problems.startingOn(lines, line);

  return problem === null ? nothing : html`
    <div
      class="line-problem ${problem.severity}"
      style=${styleMap({
        top: layout.top(line),
        left: `${lines.visualWidth(line) + kMessageGap}ch`
      })}
    >${problem.message.split("\n", 1)[0]}</div>
  `;
}
