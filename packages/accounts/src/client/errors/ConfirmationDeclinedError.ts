export class ConfirmationDeclinedError extends Error {
  constructor() {
    super("cancelled: the password was not given");
    this.name = "ConfirmationDeclinedError";
  }
}
