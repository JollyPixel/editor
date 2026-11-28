export class ServerAddressError extends Error {
  constructor(
    message: string
  ) {
    super(message);
    this.name = "ServerAddressError";
  }
}
