// Import Internal Dependencies
import { AccountsError } from "../../account/errors/AccountsError.ts";

export class ServerClaimedError extends AccountsError {
  constructor() {
    super(
      "server-claimed",
      "the server already has an owner"
    );
    this.name = "ServerClaimedError";
  }
}
