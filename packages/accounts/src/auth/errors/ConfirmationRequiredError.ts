// Import Internal Dependencies
import { AccountsError } from "../../account/errors/AccountsError.ts";

export class ConfirmationRequiredError extends AccountsError {
  constructor() {
    super(
      "confirmation-required",
      "this change needs your password again"
    );
    this.name = "ConfirmationRequiredError";
  }
}
