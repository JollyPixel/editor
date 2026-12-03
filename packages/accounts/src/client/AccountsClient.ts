// Import Internal Dependencies
import {
  memberSchema,
  type Member
} from "../account/Account.ts";
import {
  AccountsRoutesClient,
  type AccountsClientOptions
} from "./AccountsRoutesClient.ts";

export class AccountsClient extends AccountsRoutesClient<Member> {
  constructor(
    options: AccountsClientOptions
  ) {
    super(options, memberSchema);
  }
}
