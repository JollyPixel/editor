// Import Third-party Dependencies
import type { GameSettings } from "@jolly-pixel/game";
import {
  DEFAULT_LAYERS,
  DEFAULT_PROJECT_SECTIONS,
  type ProjectSectionsReply,
  type LayersSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import type { SharedSections } from "../../src/project/StudioProjectSettings.ts";

export const DEFAULT_SECTIONS: ProjectSectionsReply = {
  ...DEFAULT_PROJECT_SECTIONS,
  runtimeOptions: {}
};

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
  },
  runtimeOptions: {
    voxelmap: {
      regions: "xy"
    }
  }
};

export function sharedSections(
  layers: LayersSection = DEFAULT_LAYERS
): SharedSections {
  return Object.assign(new EventTarget(), {
    layers,
    runtimeOptions: {}
  });
}
