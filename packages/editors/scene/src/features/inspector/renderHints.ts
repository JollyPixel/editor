// Import Third-party Dependencies
import { html, type TemplateResult } from "lit";
import type { SceneRenderHintsJSON } from "@jolly-pixel/asset.scene/client";
import type {
  JollyChangeDetail,
  JollyOption
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/folder";
import "@jolly-pixel/ui/elements/select";

export type RenderHintChoice = "inherit" | "on" | "off";
export type RenderHintField = keyof SceneRenderHintsJSON;

export interface RenderHintsTarget {
  readonly id: string;
  readonly render?: Readonly<SceneRenderHintsJSON>;
}

export interface RenderHintsEdit {
  readonly readOnly: boolean;
  commit(
    render: SceneRenderHintsJSON
  ): void;
}

// CONSTANTS
const kChoices: JollyOption<RenderHintChoice>[] = [
  {
    value: "inherit",
    label: "Inherit"
  },
  {
    value: "on",
    label: "On"
  },
  {
    value: "off",
    label: "Off"
  }
];
const kTitles: Readonly<Record<RenderHintField, string>> = {
  static: "The game never recomputes the transform unless a script writes it",
  batch: "The viewport and game batch compatible meshes that share a material"
};

export function renderHintChoice(
  value: boolean | undefined
): RenderHintChoice {
  if (value === undefined) {
    return "inherit";
  }

  return value ? "on" : "off";
}

export function withRenderHint(
  render: Readonly<SceneRenderHintsJSON> | undefined,
  field: RenderHintField,
  choice: RenderHintChoice
): SceneRenderHintsJSON {
  const { [field]: _previous, ...rest } = render ?? {};

  return choice === "inherit" ?
    rest :
    {
      ...rest,
      [field]: choice === "on"
    };
}

function renderHintSelect(
  target: RenderHintsTarget,
  edit: RenderHintsEdit,
  field: RenderHintField,
  label: string
): TemplateResult {
  return html`
    <jolly-select
      label=${label}
      title=${kTitles[field]}
      .options=${kChoices}
      .value=${renderHintChoice(target.render?.[field])}
      ?readonly=${edit.readOnly}
      @jolly-change=${(event: CustomEvent<JollyChangeDetail<RenderHintChoice>>) => edit.commit(
        withRenderHint(target.render, field, event.detail.value)
      )}
    ></jolly-select>
  `;
}

export function renderHintsFolder(
  target: RenderHintsTarget,
  edit: RenderHintsEdit
): TemplateResult {
  return html`
    <jolly-folder
      key="render"
      label="Rendering"
      storage-key="scene-inspector:render"
      flush
    >
      ${renderHintSelect(target, edit, "static", "Static")}
      ${renderHintSelect(target, edit, "batch", "Batch")}
    </jolly-folder>
  `;
}
