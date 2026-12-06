// Import Internal Dependencies
import type { AccountEntity } from "../account/AccountEntity.ts";
import type { Membership } from "./Membership.ts";

export class Enrollment {
  readonly account: AccountEntity;
  readonly membership: Membership | null;

  constructor(
    account: AccountEntity,
    membership: Membership | null
  ) {
    this.account = account;
    this.membership = membership;
  }

  get admitted(): boolean {
    return this.account.owner || this.membership?.pending === false;
  }

  get pending(): boolean {
    return !this.account.owner && this.membership?.pending === true;
  }
}
