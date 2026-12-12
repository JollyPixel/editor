export class UnknownCaptureError extends Error {
  constructor(
    captureId: string,
    kept: readonly string[]
  ) {
    super(
      `No capture ${captureId}: the golem keeps ${kept.length === 0 ? "none yet" : kept.join(", ")}.`
    );
    this.name = "UnknownCaptureError";
  }
}
