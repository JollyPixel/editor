export class StudioRequestFailedError extends Error {
  constructor(
    reason: string
  ) {
    super(reason);
    this.name = "StudioRequestFailedError";
  }
}
