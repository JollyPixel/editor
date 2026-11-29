export class RemoteServersError extends Error {
  constructor(
    message: string,
    cause?: unknown
  ) {
    super(message, { cause });
    this.name = "RemoteServersError";
  }
}
