export class JsonFileError extends Error {
  constructor(
    message: string,
    cause?: unknown
  ) {
    super(message, { cause });
    this.name = "JsonFileError";
  }
}
