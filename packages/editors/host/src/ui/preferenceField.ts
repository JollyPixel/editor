// Import Third-party Dependencies
import {
  html,
  type TemplateResult
} from "lit";
import type {
  BooleanPreference,
  EnumPreference,
  RangePreference
} from "@jolly-pixel/preferences";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button-group";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/slider";

export type InputPreference =
  | BooleanPreference
  | EnumPreference
  | RangePreference;

export interface PreferenceFieldOptions {
  key: string;
  value: unknown;
  descriptionDisplay: "caption" | "tooltip";
  enumControl: "select" | "buttons";
  assign(value: unknown): void;
}

export function preferenceField(
  field: InputPreference,
  options: PreferenceFieldOptions
): TemplateResult {
  const { key, value, descriptionDisplay, enumControl, assign } = options;
  function onChange(
    event: CustomEvent<JollyChangeDetail<unknown>>
  ): void {
    assign(event.detail.value);
  }

  switch (field.type) {
    case "boolean":
      return html`
        <jolly-checkbox
          data-preference=${key}
          label=${field.label}
          description=${field.description ?? ""}
          description-display=${descriptionDisplay}
          .value=${value}
          .default=${field.default}
          @jolly-change=${onChange}
        ></jolly-checkbox>
      `;
    case "enum":
      return enumControl === "select" ?
        html`
          <jolly-select
            data-preference=${key}
            label=${field.label}
            description=${field.description ?? ""}
            description-display=${descriptionDisplay}
            .options=${field.options}
            .value=${value}
            .default=${field.default}
            @jolly-change=${onChange}
          ></jolly-select>
        ` :
        html`
          <jolly-button-group
            data-preference=${key}
            label=${field.label}
            description=${field.description ?? ""}
            description-display=${descriptionDisplay}
            .options=${field.options}
            .value=${value}
            .default=${field.default}
            @jolly-change=${onChange}
          ></jolly-button-group>
        `;
    case "range":
      return html`
        <jolly-slider
          data-preference=${key}
          label=${field.label}
          description=${field.description ?? ""}
          description-display=${descriptionDisplay}
          .min=${field.min}
          .max=${field.max}
          .step=${field.step ?? 1}
          .value=${value}
          .default=${field.default}
          @jolly-change=${onChange}
        ></jolly-slider>
      `;
    default:
      return field satisfies never;
  }
}
