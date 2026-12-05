export type FrameRateMode = "adaptive" | "display" | "capped";

export class FrameRate {
  static adaptive(): FrameRate {
    return new FrameRate("adaptive", Infinity);
  }

  static display(): FrameRate {
    return new FrameRate("display", Infinity);
  }

  static capped(
    maxFps: number
  ): FrameRate {
    if (!(maxFps > 0 && Number.isFinite(maxFps))) {
      throw new RangeError(`maxFps must be a finite number > 0, got ${maxFps}`);
    }

    return new FrameRate("capped", maxFps);
  }

  readonly mode: FrameRateMode;
  readonly maxFps: number;

  private constructor(
    mode: FrameRateMode,
    maxFps: number
  ) {
    this.mode = mode;
    this.maxFps = maxFps;
    Object.freeze(this);
  }
}
