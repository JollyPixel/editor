// Import Third-party Dependencies
import type {
  LightKind,
  LightSettings
} from "@jolly-pixel/backend.three";
import {
  FormRows,
  type FormRow,
  type SceneComponentKind
} from "@jolly-pixel/asset.scene/contract";
import { LIGHT_DEFINITION } from "@jolly-pixel/asset.scene/runtime";

// Import Internal Dependencies
import {
  SIZE_RANGE,
  UNIT_RANGE,
  choiceOptions
} from "./rows.ts";

// CONSTANTS
const kLightLabels: Readonly<Record<LightKind, string>> = {
  ambient: "Ambient",
  hemisphere: "Hemisphere",
  directional: "Directional",
  point: "Point",
  spot: "Spot"
};
const kLightKinds = choiceOptions(kLightLabels);
const kLight = new FormRows<LightSettings>();

export const LIGHT_KIND: SceneComponentKind<LightSettings> = {
  definition: LIGHT_DEFINITION,
  label: "Light",
  category: "light",
  initialData: {
    castShadow: true
  },
  icon: "actor-light",
  form(
    data: LightSettings
  ): FormRow<LightSettings>[] {
    const { kind } = data;
    const rows: FormRow<LightSettings>[] = [
      kLight.choice(["kind"], "Kind", kLightKinds),
      kLight.color(["color"], kind === "hemisphere" ? "Sky color" : "Color")
    ];
    if (kind === "hemisphere") {
      rows.push(kLight.color(["groundColor"], "Ground color"));
    }
    rows.push(kLight.number(["intensity"], "Intensity", SIZE_RANGE));
    if (kind === "point" || kind === "spot") {
      rows.push(
        kLight.number(["distance"], "Distance", SIZE_RANGE),
        kLight.number(["decay"], "Decay", SIZE_RANGE)
      );
    }
    if (kind === "spot") {
      rows.push(
        kLight.number(["angle"], "Angle", { min: 0, max: 90, step: 1 }),
        kLight.number(["penumbra"], "Penumbra", UNIT_RANGE)
      );
    }
    if (kind === "directional" || kind === "point" || kind === "spot") {
      rows.push(
        kLight.boolean(["castShadow"], "Cast shadow"),
        kLight.number(["shadowMapSize"], "Shadow map size", { min: 16, max: 8192, step: 16 }),
        kLight.number(["shadowBias"], "Shadow bias", { step: 0.0001 })
      );
    }

    return rows;
  },
  describe: (data) => {
    return { label: `${kLightLabels[data.kind]} light` };
  }
};
