// Import Internal Dependencies
import { AccountsError } from "../../account/errors/AccountsError.ts";

export class GuestsFullError extends AccountsError {
  constructor() {
    super(
      "guests-full",
      "the project has as many guests as it can take"
    );
    this.name = "GuestsFullError";
  }
}
