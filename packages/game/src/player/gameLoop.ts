// Import Third-party Dependencies
import {
  FrameRate,
  type RuntimeOptions
} from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import type {
  FrameRateMode,
  LoopSection
} from "../settings/GameSettings.ts";

// CONSTANTS
const kSmoothPacingTolerance = 2;
const kFrameRates: Readonly<Record<FrameRateMode, (maxFps: number) => FrameRate>> = {
  adaptive: () => FrameRate.adaptive(),
  display: () => FrameRate.display(),
  capped: (maxFps) => FrameRate.capped(maxFps)
};

export interface FrameRateChange {
  readonly maxFps: number;
}

export interface FrameRateChanges {
  once(
    event: "change",
    listener: (change: FrameRateChange) => void
  ): unknown;
}

export type GameLoopOptions = Required<Pick<RuntimeOptions, "frameRate" | "loop">>;

export function gameLoopOptions(
  loop: LoopSection
): GameLoopOptions {
  return {
    frameRate: kFrameRates[loop.frameRate](loop.maxFps),
    loop: {
      fixedFps: loop.fixedFps,
      snapTolerance: loop.smoothPacing ? kSmoothPacingTolerance : 0
    }
  };
}

export function warnOnceHalved(
  governor: FrameRateChanges | null,
  warn: (message: string) => void
): void {
  governor?.once("change", ({ maxFps }) => {
    warn(
      `Rendering at ${Math.round(maxFps)} fps: frames kept missing the ` +
      "display refresh. Set the frame rate to Display rate in the project's " +
      "Game loop settings to keep the full rate."
    );
  });
}
