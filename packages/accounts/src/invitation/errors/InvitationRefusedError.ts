// Import Internal Dependencies
import { AccountsError } from "../../account/errors/AccountsError.ts";

export class InvitationRefusedError extends AccountsError {
  constructor(
    message: string
  ) {
    super(
      "invitation-refused",
      message
    );
    this.name = "InvitationRefusedError";
  }
}
