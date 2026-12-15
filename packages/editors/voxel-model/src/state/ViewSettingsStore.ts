// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  VOXEL_MODEL_PREFERENCES,
  type VoxelModelPreferences
} from "../preferences.ts";

// CONSTANTS
const kFields = VOXEL_MODEL_PREFERENCES.fields;
export const LIGHTING_MODES = Object.freeze(
  kFields.lighting.options.map((option) => option.value)
);
export const KEY_LIGHT_PRESETS = Object.freeze(
  kFields.keyLight.options.map((option) => option.value)
);

export type LightingMode = VoxelModelPreferences["lighting"];
export type KeyLightPreset = VoxelModelPreferences["keyLight"];

export type ViewSettings = Pick<
  VoxelModelPreferences,
  | "lighting"
  | "keyLight"
  | "reflections"
  | "shadows"
  | "glow"
  | "grid"
  | "highlights"
>;

export function isLit(
  settings: Pick<ViewSettings, "lighting">
): boolean {
  return settings.lighting !== "flat";
}

export type ViewSettingsEvents = {
  change: (settings: ViewSettings) => void;
};

export class ViewSettingsStore extends Emitter<ViewSettingsEvents> {
  #preferences: Preferences;
  #settings: ViewSettings;

  constructor(
    preferences: Preferences
  ) {
    super();
    this.#preferences = preferences;
    this.#settings = this.#read();
    preferences.watch(VOXEL_MODEL_PREFERENCES, () => {
      const settings = this.#read();
      if (JSON.stringify(settings) !== JSON.stringify(this.#settings)) {
        this.#settings = settings;
        this.emit("change", settings);
      }
    });
  }

  get settings(): ViewSettings {
    return this.#settings;
  }

  follow(
    apply: (settings: ViewSettings) => void
  ): () => void {
    apply(this.settings);

    return this.subscribe("change", apply);
  }

  update(
    patch: Partial<ViewSettings>
  ): void {
    this.#preferences.update(VOXEL_MODEL_PREFERENCES, patch);
  }

  #read(): ViewSettings {
    const {
      lighting,
      keyLight,
      reflections,
      shadows,
      glow,
      grid,
      highlights
    } = this.#preferences.values(VOXEL_MODEL_PREFERENCES);

    return {
      lighting,
      keyLight,
      reflections,
      shadows,
      glow,
      grid,
      highlights
    };
  }
}
