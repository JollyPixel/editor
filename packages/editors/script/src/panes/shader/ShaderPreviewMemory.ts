// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { SHADER_PREVIEW_PREFERENCES } from "../../preferences.ts";
import { ShaderPreviewSetup } from "./ShaderPreviewSetup.ts";

export const SHADER_PREVIEW_MEMORY_CAPACITY = 128;

export interface ShaderPreviewMemoryOptions {
  preferences: Preferences;
  assetId: string;
}

export class ShaderPreviewMemory {
  #preferences: Preferences;
  #assetId: string;

  constructor(
    options: ShaderPreviewMemoryOptions
  ) {
    this.#preferences = options.preferences;
    this.#assetId = options.assetId;
  }

  recall(): ShaderPreviewSetup {
    const { assets } = this.#preferences.values(SHADER_PREVIEW_PREFERENCES);

    return ShaderPreviewSetup.parse(
      Object.hasOwn(assets, this.#assetId) ? assets[this.#assetId] : null
    );
  }

  remember(
    setup: ShaderPreviewSetup
  ): void {
    const { assets } = this.#preferences.values(SHADER_PREVIEW_PREFERENCES);
    const entries = Object.entries(assets)
      .filter(([assetId]) => assetId !== this.#assetId);
    if (!setup.equals(ShaderPreviewSetup.default)) {
      entries.push([this.#assetId, JSON.stringify(setup)]);
    }

    this.#preferences.assign(
      SHADER_PREVIEW_PREFERENCES,
      "assets",
      Object.fromEntries(entries.slice(-SHADER_PREVIEW_MEMORY_CAPACITY))
    );
  }
}
