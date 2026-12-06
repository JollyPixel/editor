// Import Internal Dependencies
import { AccountsError } from "../../account/errors/AccountsError.ts";

export class InvitationNotFoundError extends AccountsError {
  constructor() {
    super(
      "invitation-not-found",
      "the invitation has expired, was used or was revoked"
    );
    this.name = "InvitationNotFoundError";
  }
}
