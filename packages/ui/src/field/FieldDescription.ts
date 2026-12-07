// Import Third-party Dependencies
import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type ReactiveControllerHost,
  type TemplateResult
} from "lit";

// Import Internal Dependencies
import { DescriptionHint } from "./DescriptionHint.ts";
import { descriptionHintStyles } from "./DescriptionHint.styles.ts";
import {
  placeDescription,
  type DescriptionPlacement,
  type FieldDescriptionDisplay
} from "./descriptionPlacement.ts";
import { revealOverflowTitle } from "../interaction/overflowTitle.ts";

import "../icon/Icon.ts";

// CONSTANTS
const kCaptionStyles = css`
  .row:has(.label-caption),
  .row:has(.label-caption) .label-cell {
    align-items: flex-start;
  }

  .label-stack {
    display: flex;
    flex-direction: column;
    flex: 0 1 auto;
    order: -1;
    min-width: 0;
  }

  .label-stack > .label {
    line-height: var(--jolly-control-height, 20px);
  }

  .label-caption {
    display: var(--jolly-field-caption-display, block);
    margin-block-end: var(--jolly-space-1, 4px);
    color: var(--jolly-text-muted);
    font-size: 0.9em;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  :host([description-display="caption"]) .hint {
    display: var(--jolly-field-caption-hint-display, none);
    margin-block-start: calc((var(--jolly-control-height, 20px) - 14px) / 2);
    margin-inline: 2px 0;
  }
`;

export const fieldDescriptionStyles: CSSResultGroup = [
  descriptionHintStyles,
  kCaptionStyles
];

export interface DescribedLabel {
  label: string;
  description: string;
  display: FieldDescriptionDisplay;
}

export interface DescriptionSlots {
  hint: TemplateResult | typeof nothing;
  label: TemplateResult | typeof nothing;
  block: TemplateResult | typeof nothing;
}

export class FieldDescription {
  #hint: DescriptionHint;

  constructor(
    host: ReactiveControllerHost
  ) {
    this.#hint = new DescriptionHint(host);
  }

  render(
    field: DescribedLabel,
    labelColumn: boolean
  ): DescriptionSlots {
    const placement = placeDescription(
      field.display,
      field.description,
      labelColumn && field.label !== ""
    );

    return {
      hint: placement === "tooltip" || placement === "caption" ?
        this.#hint.render(field.label, field.description) :
        nothing,
      label: labelColumn ? renderLabel(field, placement) : nothing,
      block: placement === "block" ? html`
        <p class="description">
          <jolly-icon name="info"></jolly-icon>
          <span>${field.description}</span>
        </p>
      ` : nothing
    };
  }
}

function renderLabel(
  field: DescribedLabel,
  placement: DescriptionPlacement
): TemplateResult {
  const label = html`<span
    class="label"
    @pointerenter=${revealOverflowTitle}
  >${field.label}</span>`;
  if (placement !== "caption") {
    return label;
  }

  return html`<span class="label-stack">${label}<span
    class="label-caption"
  >${field.description}</span></span>`;
}
