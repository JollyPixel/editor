// Import Third-party Dependencies
import {
  LitElement,
  html,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";

// Import Internal Dependencies
import { propertyRowStyles } from "./PropertyRow.styles.ts";
import { hiddenStyles } from "../theme/styles/hiddenStyles.ts";
import {
  FieldDescription,
  fieldDescriptionStyles
} from "../field/FieldDescription.ts";
import type { FieldDescriptionDisplay } from "../field/descriptionPlacement.ts";
import {
  DEFAULT_STACK_BELOW,
  LabelStackController,
  type FieldLabelPosition
} from "../field/controllers/LabelStackController.ts";
import type { FieldAlign } from "../field/JollyField.ts";
import type { SearchQuery } from "../core/search/SearchQuery.ts";
import type { Searchable } from "../core/search/Searchable.ts";

@customElement("jolly-property-row")
export class PropertyRow extends LitElement implements Searchable {
  static override styles = [
    propertyRowStyles,
    fieldDescriptionStyles,
    hiddenStyles
  ];

  @property({ type: String })
  declare label: string;

  @property({ type: String })
  declare description: string;

  @property({ type: String, reflect: true })
  declare align: FieldAlign;

  @property({
    type: String,
    attribute: "label-position",
    reflect: true
  })
  declare labelPosition: FieldLabelPosition;

  @property({
    type: Number,
    attribute: "stack-below"
  })
  declare stackBelow: number;

  @property({
    type: String,
    attribute: "description-display",
    reflect: true
  })
  declare descriptionDisplay: FieldDescriptionDisplay;

  #description = new FieldDescription(this);

  constructor() {
    super();

    this.label = "";
    this.description = "";
    this.align = "start";
    this.labelPosition = "inline";
    this.stackBelow = DEFAULT_STACK_BELOW;
    this.descriptionDisplay = "block";
    new LabelStackController(this);
  }

  applySearch(
    query: SearchQuery
  ): number {
    return query.matches(this.label) ? 1 : 0;
  }

  override render(): TemplateResult {
    const description = this.#description.render(
      {
        label: this.label,
        description: this.description,
        display: this.descriptionDisplay
      },
      this.label !== ""
    );

    return html`
      <div class="row">
        <div class="leading">
          <div class="label-cell">${description.hint}${description.label}</div>
        </div>
        <div class="value"><slot></slot></div>
      </div>
      ${description.block}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-property-row": PropertyRow;
  }
}
