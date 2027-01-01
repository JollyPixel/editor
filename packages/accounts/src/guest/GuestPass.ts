// Import Node.js Dependencies
import type { IncomingHttpHeaders } from "node:http";

// Import Third-party Dependencies
import {
  GUEST_USERNAME,
  GUEST_VIA,
  type PeerIdentity,
  type PeerProfileMetadata
} from "@jolly-pixel/network";

// Import Internal Dependencies
import { GUEST_ROLE } from "../account/Account.ts";
import { SecretToken } from "../auth/SecretToken.ts";
import type { SessionCookie } from "../session/SessionCookie.ts";
import {
  guestSubject,
  type Guest
} from "./Guest.ts";

// CONSTANTS
const kIdBytes = 16;
const kLowestNumber = 10_000;
const kNumbers = 90_000;

export class GuestPass {
  static mint(): GuestPass {
    return new GuestPass(SecretToken.mint());
  }

  static read(
    headers: IncomingHttpHeaders,
    cookie: SessionCookie
  ): GuestPass | null {
    const token = cookie.read(headers);

    return token === null ? null : new GuestPass(token);
  }

  readonly token: SecretToken;
  readonly guest: Readonly<Guest>;

  private constructor(
    token: SecretToken
  ) {
    const { digest } = token;
    this.token = token;
    this.guest = Object.freeze({
      id: digest.toString("hex", 0, kIdBytes),
      username: GUEST_USERNAME +
        String(kLowestNumber + (digest.readUInt32BE(kIdBytes) % kNumbers))
    });
  }

  get identity(): PeerIdentity {
    const { id, username } = this.guest;

    return {
      subject: guestSubject(id),
      role: GUEST_ROLE,
      profile: {
        username,
        peerId: id,
        avatar: null,
        via: GUEST_VIA,
        visitor: true
      } satisfies PeerProfileMetadata
    };
  }
}
