// Import Third-party Dependencies
import type {
  TextAlign,
  TextSettings
} from "@jolly-pixel/backend.three";
import {
  FormRows,
  type FormRow,
  type SceneComponentKind,
  type SceneComponentSummary
} from "@jolly-pixel/editor.host/scene";
import { TEXT_DEFINITION } from "@jolly-pixel/asset.scene/runtime";

// Import Internal Dependencies
import {
  SEGMENT_RANGE,
  SIZE_RANGE,
  SURFACE_ROWS,
  choiceOptions
} from "./rows.ts";

// CONSTANTS
const kTextLength = 24;
const kAlignLabels: Readonly<Record<TextAlign, string>> = {
  left: "Left",
  center: "Center",
  right: "Right"
};
const kTextAligns = choiceOptions(kAlignLabels);
const kText = new FormRows<TextSettings>();

export const TEXT_KIND: SceneComponentKind<TextSettings> = {
  definition: TEXT_DEFINITION,
  label: "Text",
  category: "3d",
  initialData: {
    text: "Text"
  },
  form: textForm,
  describe: describeText
};

function textForm(
  data: TextSettings
): FormRow<TextSettings>[] {
  return [
    {
      control: "text",
      path: ["text"],
      label: "Text"
    },
    kText.choice(["align"], "Align", kTextAligns),
    kText.color(["material", "color"], "Color"),
    kText.number(["size"], "Size", SIZE_RANGE),
    kText.number(["depth"], "Depth", { min: 0, step: 0.05 }),
    kText.number(["curveSegments"], "Curve segments", SEGMENT_RANGE),
    kText.boolean(["bevel"], "Bevel"),
    ...data.bevel ?
      [
        kText.number(["bevelThickness"], "Bevel thickness", { min: 0, step: 0.01 }),
        kText.number(["bevelSize"], "Bevel size", { min: 0, step: 0.01 })
      ] :
      [],
    ...SURFACE_ROWS
  ];
}

function describeText(
  data: TextSettings
): SceneComponentSummary {
  const [line = ""] = data.text.trim().split("\n");

  return line === "" ?
    { label: "Text" } :
    {
      label: "Text",
      detail: `"${clip(line)}"`
    };
}

function clip(
  text: string
): string {
  return text.length > kTextLength ?
    `${text.slice(0, kTextLength - 1).trimEnd()}…` :
    text;
}
