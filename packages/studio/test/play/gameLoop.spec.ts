// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FrameRate } from "@jolly-pixel/backend.three";
import { DEFAULT_LOOP } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  gameLoopOptions,
  warnOnceHalved,
  type FrameRateChange,
  type FrameRateChanges
} from "../../src/play/gameLoop.ts";

class FakeGovernor implements FrameRateChanges {
  #listeners: Array<(change: FrameRateChange) => void> = [];

  once(
    _event: "change",
    listener: (change: FrameRateChange) => void
  ): this {
    this.#listeners.push(listener);

    return this;
  }

  halve(
    maxFps: number
  ): void {
    for (const listener of this.#listeners.splice(0)) {
      listener({ maxFps });
    }
  }
}

describe("gameLoopOptions", () => {
  test("keeps the adaptive frame rate and no pacing by default", () => {
    assert.deepEqual(gameLoopOptions(DEFAULT_LOOP), {
      frameRate: FrameRate.adaptive(),
      loop: {
        fixedFps: 60,
        snapTolerance: 0
      }
    });
  });

  test("maps each frame rate mode, the simulation rate and smooth pacing", () => {
    const display = gameLoopOptions({
      ...DEFAULT_LOOP,
      fixedFps: 120,
      frameRate: "display",
      smoothPacing: true
    });
    const capped = gameLoopOptions({
      ...DEFAULT_LOOP,
      frameRate: "capped",
      maxFps: 30
    });

    assert.deepEqual(display, {
      frameRate: FrameRate.display(),
      loop: {
        fixedFps: 120,
        snapTolerance: 2
      }
    });
    assert.deepEqual(capped.frameRate, FrameRate.capped(30));
  });
});

describe("warnOnceHalved", () => {
  test("warns with the halved rate on the first change only", () => {
    const governor = new FakeGovernor();
    const warnings: string[] = [];
    warnOnceHalved(governor, (message) => warnings.push(message));

    governor.halve(29.97);
    governor.halve(30);

    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^Rendering at 30 fps/);
  });

  test("never warns without a governor", () => {
    const warnings: string[] = [];

    warnOnceHalved(null, (message) => warnings.push(message));

    assert.deepEqual(warnings, []);
  });
});
