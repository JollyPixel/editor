export class GameLoadError extends Error {
  constructor(
    message: string
  ) {
    super(message);
    this.name = "GameLoadError";
  }
}
