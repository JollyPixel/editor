// Import Third-party Dependencies
import {
  nothing,
  type TemplateResult
} from "lit";
import {
  html,
  literal,
  type StaticValue
} from "lit/static-html.js";
import type {
  JSONObject,
  JSONValue
} from "@jolly-pixel/asset.scene/client";
import type { EasingJSON } from "@jolly-pixel/ecs";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/color";
import "@jolly-pixel/ui/elements/easing";
import { LayerGrid } from "@jolly-pixel/ui/elements/layer-grid";
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/text";
import "@jolly-pixel/ui/elements/vector2";
import "@jolly-pixel/ui/elements/vector3";
import "@jolly-pixel/ui/elements/vector4";

type ChangeEvent<TValue> = CustomEvent<JollyChangeDetail<TValue>>;

export type VectorSize = 2 | 3 | 4;

export interface FieldEdit {
  readOnly: boolean;
  preview(
    value: JSONValue
  ): void;
  commit(
    value: JSONValue
  ): void;
}

export interface NumberRange {
  min?: number;
  max?: number;
  step?: number;
  fallback?: unknown;
}

export interface LayersEdit {
  readOnly: boolean;
  commit(
    bits: number
  ): void;
}

export interface LayerGridView {
  names: Readonly<Record<number, string>>;
  count?: number;
  columns?: number;
  title?: string;
}

export interface TextOptions {
  placeholder?: string;
  parse?: (text: string) => JSONValue;
}

// CONSTANTS
const kVectorTags: Readonly<Record<VectorSize, StaticValue>> = {
  2: literal`jolly-vector2`,
  3: literal`jolly-vector3`,
  4: literal`jolly-vector4`
};

export function numberField(
  label: string,
  value: number,
  edit: FieldEdit,
  range: NumberRange = {}
): TemplateResult {
  return html`
    <jolly-number
      label=${label}
      .value=${value}
      .default=${range.fallback}
      .min=${range.min ?? -Infinity}
      .max=${range.max ?? Infinity}
      .step=${range.step ?? 1}
      ?readonly=${edit.readOnly}
      @jolly-input=${(event: ChangeEvent<number>) => edit.preview(event.detail.value)}
      @jolly-change=${(event: ChangeEvent<number>) => edit.commit(event.detail.value)}
    ></jolly-number>
  `;
}

export function checkboxField(
  label: string,
  value: boolean,
  edit: FieldEdit
): TemplateResult {
  return html`
    <jolly-checkbox
      label=${label}
      .value=${value}
      ?readonly=${edit.readOnly}
      @jolly-change=${(event: ChangeEvent<boolean>) => edit.commit(event.detail.value)}
    ></jolly-checkbox>
  `;
}

export function layersField(
  label: string,
  bits: number,
  edit: LayersEdit,
  view: LayerGridView
): TemplateResult {
  return html`
    <jolly-layer-grid
      label=${label}
      label-position="top"
      title=${view.title ?? nothing}
      .count=${view.count ?? LayerGrid.Defaults.count}
      .columns=${view.columns ?? LayerGrid.Defaults.columns}
      .names=${view.names}
      .value=${bits}
      ?readonly=${edit.readOnly}
      @jolly-change=${(event: ChangeEvent<number>) => edit.commit(event.detail.value)}
    ></jolly-layer-grid>
  `;
}

export function colorField(
  label: string,
  value: string,
  edit: FieldEdit,
  fallback?: unknown
): TemplateResult {
  return html`
    <jolly-color
      label=${label}
      .value=${value}
      .default=${fallback}
      ?readonly=${edit.readOnly}
      @jolly-input=${(event: ChangeEvent<string>) => edit.preview(event.detail.value)}
      @jolly-change=${(event: ChangeEvent<string>) => edit.commit(event.detail.value)}
    ></jolly-color>
  `;
}

export function easingField(
  label: string,
  value: EasingJSON,
  edit: FieldEdit
): TemplateResult {
  return html`
    <jolly-easing
      label=${label}
      .value=${value}
      ?readonly=${edit.readOnly}
      @jolly-input=${(event: ChangeEvent<EasingJSON>) => edit.preview(event.detail.value)}
      @jolly-change=${(event: ChangeEvent<EasingJSON>) => edit.commit(event.detail.value)}
    ></jolly-easing>
  `;
}

export function textField(
  label: string,
  value: string,
  edit: FieldEdit,
  options: TextOptions = {}
): TemplateResult {
  const { placeholder, parse = (text: string) => text } = options;

  return html`
    <jolly-text
      label=${label}
      placeholder=${placeholder ?? nothing}
      .value=${value}
      ?readonly=${edit.readOnly}
      @jolly-change=${(event: ChangeEvent<string>) => edit.commit(parse(event.detail.value))}
    ></jolly-text>
  `;
}

export function vectorField(
  label: string,
  size: VectorSize,
  value: JSONObject,
  edit: FieldEdit,
  range: NumberRange = {}
): TemplateResult {
  const tag = kVectorTags[size];

  return html`
    <${tag}
      label=${label}
      .value=${value}
      .default=${range.fallback}
      .min=${range.min ?? -Infinity}
      .max=${range.max ?? Infinity}
      .step=${range.step ?? 0.1}
      ?readonly=${edit.readOnly}
      @jolly-input=${(event: ChangeEvent<JSONObject>) => edit.preview(event.detail.value)}
      @jolly-change=${(event: ChangeEvent<JSONObject>) => edit.commit(event.detail.value)}
    ></${tag}>
  `;
}
