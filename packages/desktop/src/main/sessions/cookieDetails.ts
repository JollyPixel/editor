// Import Third-party Dependencies
import { parseSetCookie, type SetCookie } from "cookie";
import type { CookiesSetDetails } from "electron";

export function cookieDetails(
  url: URL,
  setCookie: string
): CookiesSetDetails {
  const {
    name,
    value,
    maxAge,
    path,
    httpOnly,
    secure,
    sameSite
  } = parseSetCookie(setCookie);
  if (value === undefined || maxAge === undefined) {
    throw new Error(`The session cookie "${name}" has no value or lifetime.`);
  }

  return {
    url: url.origin,
    name,
    value,
    path,
    httpOnly,
    secure,
    sameSite: electronSameSite(sameSite),
    expirationDate: Date.now() / 1_000 + maxAge
  };
}

function electronSameSite(
  sameSite: SetCookie["sameSite"]
): CookiesSetDetails["sameSite"] {
  switch (sameSite) {
    case true:
    case "strict":
      return "strict";
    case "lax":
      return "lax";
    case "none":
      return "no_restriction";
    default:
      return "unspecified";
  }
}
