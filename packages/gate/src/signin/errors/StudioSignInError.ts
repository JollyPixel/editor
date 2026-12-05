export class StudioSignInError extends Error {
  constructor(
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "StudioSignInError";
  }
}
