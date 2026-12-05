// Import Third-party Dependencies
import type { GameSettings } from "@jolly-pixel/server";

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
