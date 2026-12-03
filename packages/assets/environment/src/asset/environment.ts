// Import Third-party Dependencies
import type { AssetKindDescriptor } from "@jolly-pixel/asset-server";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  EnvironmentFile,
  EnvironmentPresetName
} from "../network/types.ts";

// CONSTANTS
export const ENVIRONMENT_KIND = "environment";
export const ENVIRONMENT_PRESET_NAMES = Object.freeze(
  Object.keys(Systems.ENVIRONMENT_PRESETS) as EnvironmentPresetName[]
);
export const ENVIRONMENT_COMMAND = "environment.command";
export const ENVIRONMENT_EXTENSION = ".environment.json";

export const ENVIRONMENT_ASSET: AssetKindDescriptor = {
  kind: ENVIRONMENT_KIND,
  label: "Environment",
  extension: ENVIRONMENT_EXTENSION,
  icon: {
    svg: `
      <circle cx="32" cy="32" r="24" fill="#2b1d16" stroke="#2b1d16" stroke-width="5" />
      <path d="M8.76 26 A24 24 0 0 1 55.24 26 Z" fill="#4fa3ff" />
      <path d="M8.76 26 H55.24 A24 24 0 0 1 55.92 34 H8.08 A24 24 0 0 1 8.76 26 Z" fill="#ffb36b" />
      <path d="M34 34 A6 6 0 0 1 46 34 Z" fill="#ffe14d" />
      <path d="M8.08 34 H55.92 A24 24 0 0 1 8.08 34 Z" fill="#6a4e3a" />
      <ellipse cx="21" cy="18" rx="5" ry="2.6" transform="rotate(-35 21 18)" fill="#ffffff" opacity="0.75" />
    `,
    viewBox: "0 0 64 64"
  }
};

export function createEnvironmentFile(
  preset: EnvironmentPresetName = "default"
): EnvironmentFile {
  return structuredClone(Systems.ENVIRONMENT_PRESETS[preset]);
}
