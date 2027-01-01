// Import Internal Dependencies
import type { AccountsErrorCode } from "../account/errors/AccountsError.ts";

// CONSTANTS
export const ACCOUNTS_URL_PATH = "/api/accounts/";
export const ACCOUNTS_ROUTES = {
  register: {
    method: "POST",
    path: "register"
  },
  login: {
    method: "POST",
    path: "login"
  },
  join: {
    method: "POST",
    path: "join"
  },
  logout: {
    method: "POST",
    path: "logout"
  },
  me: {
    method: "GET",
    path: "me"
  },
  guest: {
    method: "POST",
    path: "guest"
  },
  confirm: {
    method: "POST",
    path: "confirm"
  },
  replaceAvatar: {
    method: "PUT",
    path: "avatar"
  },
  avatar: {
    method: "GET",
    path: ":accountId/avatar"
  },
  agentAvatar: {
    method: "GET",
    path: "agents/:tokenId/avatar"
  }
} as const;
export const ACCOUNTS_REQUEST_ERROR_CODES = [
  "cross-origin",
  "payload-too-large",
  "invalid-request",
  "not-found",
  "unauthenticated",
  "unknown"
] as const;
export const AVATAR_VERSION_PARAM = "v";

export type AccountsRouteName = keyof typeof ACCOUNTS_ROUTES;
export type AccountsRequestErrorCode =
  typeof ACCOUNTS_REQUEST_ERROR_CODES[number];
export type AccountsFailureCode = AccountsErrorCode | AccountsRequestErrorCode;

export function avatarPath(
  accountId: string,
  hash: string
): string {
  const path = ACCOUNTS_ROUTES.avatar.path.replace(":accountId", accountId);

  return `${ACCOUNTS_URL_PATH}${path}?${AVATAR_VERSION_PARAM}=${hash}`;
}

export function agentAvatarPath(
  tokenId: string,
  hash: string
): string {
  const path = ACCOUNTS_ROUTES.agentAvatar.path.replace(":tokenId", tokenId);

  return `${ACCOUNTS_URL_PATH}${path}?${AVATAR_VERSION_PARAM}=${hash}`;
}
