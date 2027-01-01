// Import Internal Dependencies
import { AccountsError } from "../../account/errors/AccountsError.ts";

export class GuestsRefusedError extends AccountsError {
  constructor() {
    super(
      "guests-refused",
      "the project is closed to guests"
    );
    this.name = "GuestsRefusedError";
  }
}
