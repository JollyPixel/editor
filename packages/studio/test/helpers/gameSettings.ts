// Import Third-party Dependencies
import {
  DEFAULT_LAYERS,
  type GameSettings,
  type LayersSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import type { LayerNamesSource } from "../../src/project/StudioProjectSettings.ts";

export const MOON_SETTINGS: GameSettings = {
  physics: {
    engine: "rapier",
    gravity: {
      x: 0,
      y: -1.62,
      z: 0
    }
  },
  loop: {
    fixedFps: 120,
    frameRate: "display",
    maxFps: 60,
    smoothPacing: true
  }
};

export function layerNamesSource(
  layers: LayersSection = DEFAULT_LAYERS
): LayerNamesSource {
  return Object.assign(new EventTarget(), { layers });
}
