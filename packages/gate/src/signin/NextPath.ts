// Import Third-party Dependencies
import { INVITATION_PARAM } from "@jolly-pixel/accounts";

// CONSTANTS
const kLocalPath = /^\/(?:[^/\\].*)?$/u;
const kFirstPrintable = 0x20;
const kDelete = 0x7F;
const kProjectPrefix = /^\/p\/[A-Za-z0-9][\w.-]*\//u;
const kHome = "/";

export class NextPath {
  static readonly HOME = new NextPath(kHome);

  static parse(
    value: unknown
  ): NextPath {
    if (
      typeof value !== "string" ||
      !kLocalPath.test(value) ||
      hasControlCharacter(value)
    ) {
      return NextPath.HOME;
    }

    return new NextPath(value);
  }

  readonly value: string;
  readonly projectPrefix: string | null;
  readonly invitationToken: string | null;

  private constructor(
    value: string
  ) {
    this.value = value;
    this.projectPrefix = kProjectPrefix.exec(value)?.[0] ?? null;
    this.invitationToken = this.projectPrefix === null ?
      null :
      new URL(value, "http://gate.invalid").searchParams.get(INVITATION_PARAM) || null;
  }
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
