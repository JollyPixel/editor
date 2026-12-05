// Import Third-party Dependencies
import { INVITATION_PARAM } from "@jolly-pixel/accounts";

// CONSTANTS
const kLocalPath = /^\/(?:[^/\\].*)?$/u;
const kFirstPrintable = 0x20;
const kDelete = 0x7F;
const kProjectPrefix = /^\/p\/[^/?#]+\//u;

export function parseNextPath(
  value: unknown
): string {
  if (
    typeof value !== "string" ||
    !kLocalPath.test(value) ||
    hasControlCharacter(value)
  ) {
    return "/";
  }

  return value;
}

export function projectPrefix(
  nextPath: string
): string | null {
  return kProjectPrefix.exec(nextPath)?.[0] ?? null;
}

export function invitationToken(
  nextPath: string
): string | null {
  if (projectPrefix(nextPath) === null) {
    return null;
  }

  return new URL(nextPath, "http://gate.invalid").searchParams.get(INVITATION_PARAM) || null;
}

function hasControlCharacter(
  value: string
): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < kFirstPrintable || code === kDelete) {
      return true;
    }
  }

  return false;
}
