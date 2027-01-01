// Import Third-party Dependencies
import type {
  FastifyReply,
  FastifyRequest,
  RequestPayload
} from "fastify";
import type {
  Account,
  Member
} from "@jolly-pixel/accounts";
import type {
  Accounts,
  AccountsRealm,
  ConfirmChange
} from "@jolly-pixel/accounts/node";

// Import Internal Dependencies
import { CONFIRMATION_HEADER } from "../api.ts";
import { ApiError } from "./errors/ApiError.ts";
import type { RequestScoped } from "./RequestScoped.ts";

declare module "fastify" {
  interface FastifyRequest {
    account: Member | null;
    role: string | null;
  }
}

export type AuthenticateHook = (
  request: FastifyRequest,
  reply: FastifyReply,
  payload: RequestPayload
) => Promise<RequestPayload>;

export function authenticate(
  realm: RequestScoped<AccountsRealm>
): AuthenticateHook {
  return async(request, _reply, payload) => {
    request.account = realm(request).signedIn(request.headers);
    signedInAccount(request);

    return payload;
  };
}

export function admitRole(
  realm: RequestScoped<AccountsRealm>
): AuthenticateHook {
  return async(request, _reply, payload) => {
    request.role = realm(request).resolveRole(request.headers);
    admittedRole(request);

    return payload;
  };
}

export function admittedRole(
  request: FastifyRequest
): string {
  if (request.role === null) {
    throw unauthenticated();
  }

  return request.role;
}

export function signedInAccount(
  request: FastifyRequest
): Member {
  if (request.account === null) {
    throw unauthenticated();
  }

  return request.account;
}

export function sessionAccount(
  accounts: Pick<Accounts, "signedIn">,
  request: FastifyRequest
): Account {
  const account = accounts.signedIn(request.headers);
  if (account === null) {
    throw unauthenticated();
  }

  return account;
}

export function confirmChange(
  accounts: Pick<Accounts, "redeemConfirmation">,
  account: Account,
  request: FastifyRequest
): ConfirmChange {
  const confirmation = request.headers[CONFIRMATION_HEADER];

  return () => accounts.redeemConfirmation(
    account.id,
    typeof confirmation === "string" ? confirmation : undefined
  );
}

function unauthenticated(): ApiError {
  return new ApiError(401, "unauthenticated", "no valid session");
}
