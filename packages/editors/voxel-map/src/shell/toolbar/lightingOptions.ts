// Import Third-party Dependencies
import type {
  IconName,
  JollyOption
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { VOXEL_MAP_PREFERENCES } from "../../preferences.ts";
import type { LightingMode } from "../../state/index.ts";
import "./viewIcons.ts";

export interface LightingOption extends JollyOption<LightingMode> {
  icon: IconName;
}

// CONSTANTS
const kLightingOptions: Record<LightingMode, LightingOption> = {
  flat: {
    value: "flat",
    label: "Flat",
    icon: "view-flat"
  },
  studio: {
    value: "studio",
    label: "Studio",
    icon: "view-studio"
  },
  day: {
    value: "day",
    label: "Day",
    icon: "view-day"
  },
  night: {
    value: "night",
    label: "Night",
    icon: "view-night"
  }
};

export const LIGHTING_OPTIONS: readonly LightingOption[] = VOXEL_MAP_PREFERENCES.fields.lighting.options.map(
  ({ value }) => kLightingOptions[value]
);

export function lightingOption(
  mode: LightingMode
): LightingOption {
  return kLightingOptions[mode];
}
