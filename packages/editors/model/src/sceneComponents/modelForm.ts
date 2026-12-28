// Import Third-party Dependencies
import {
  FormRows,
  type ChoiceOption,
  type FormRow
} from "@jolly-pixel/asset.scene/contract";
import type {
  Model,
  ModelSettings
} from "@jolly-pixel/backend.three";

// CONSTANTS
const kRows = new FormRows<ModelSettings>();
const kNoAnimation: ChoiceOption = {
  value: "",
  label: "None"
};

export function modelForm(
  data: ModelSettings,
  model: Model | null
): FormRow<ModelSettings>[] {
  const names = new Set(model?.animations.map((clip) => clip.name));
  if (data.animation !== "") {
    names.add(data.animation);
  }
  const animations: ChoiceOption[] = [
    kNoAnimation,
    ...[...names].map((name) => {
      return {
        value: name,
        label: name
      };
    })
  ];

  return [
    kRows.choice(["animation"], "Animation", animations),
    kRows.boolean(["castShadow"], "Cast shadow"),
    kRows.boolean(["receiveShadow"], "Receive shadow")
  ];
}
