// Import Internal Dependencies
import type {
  Account,
  Member
} from "../account/Account.ts";

export type RegistrationResult<TAccount extends Account = Member> =
  | {
    status: "active";
    account: TAccount;
  }
  | {
    status: "pending";
  };
