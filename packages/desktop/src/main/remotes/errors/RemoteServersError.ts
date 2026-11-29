export class RemoteServersError extends Error {
  constructor(
    message: string
  ) {
    super(message);
    this.name = "RemoteServersError";
  }
}
