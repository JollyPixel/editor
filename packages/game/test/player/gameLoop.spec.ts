// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FrameRate } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import {
  gameLoopOptions,
  warnOnceHalved,
  type FrameRateChange
} from "#src/player/gameLoop.ts";
import { DEFAULT_LOOP } from "#src/settings/GameSettings.ts";

describe("gameLoopOptions", () => {
  test("maps each frame rate mode, the simulation rate and smooth pacing", () => {
    for (const [settings, frameRate, fixedFps, snapTolerance] of [
      [{}, FrameRate.adaptive(), 60, 0],
      [{ fixedFps: 120, frameRate: "display", smoothPacing: true }, FrameRate.display(), 120, 2],
      [{ frameRate: "capped", maxFps: 30 }, FrameRate.capped(30), 60, 0]
    ] as const) {
      assert.deepEqual(gameLoopOptions({ ...DEFAULT_LOOP, ...settings }), {
        frameRate,
        loop: {
          fixedFps,
          snapTolerance
        }
      });
    }
  });
});

describe("warnOnceHalved", () => {
  test("warns with the halved rate on the first change only, never without a governor", () => {
    const listeners: Array<(change: FrameRateChange) => void> = [];
    const governor = {
      once: (_event: "change", listener: (change: FrameRateChange) => void) => listeners.push(listener)
    };
    const warnings: string[] = [];

    warnOnceHalved(null, (message) => warnings.push(message));
    warnOnceHalved(governor, (message) => warnings.push(message));
    assert.equal(listeners.length, 1);
    listeners[0]({ maxFps: 29.97 });

    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^Rendering at 30 fps/);
  });
});
