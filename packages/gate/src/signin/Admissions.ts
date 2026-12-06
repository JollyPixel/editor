// Import Third-party Dependencies
import {
  InvalidUsernameError,
  Username
} from "@jolly-pixel/accounts";
import type { ApiFailureCode } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { ExternalIdentity } from "../identity/ExternalIdentity.ts";
import type { IdentityStore } from "../identity/IdentityStore.ts";
import { suggestUsername } from "../identity/suggestUsername.ts";
import type { NextPath } from "./NextPath.ts";
import type {
  StudioSignIn,
  StudioSignInResult
} from "./StudioSignIn.ts";

// CONSTANTS
const kRefusals = new Map<ApiFailureCode, Refusal>([
  ["invitation-required", "invitation-required"],
  ["invitation-not-found", "invitation-not-found"],
  ["invitation-refused", "invitation-refused"],
  ["not-found", "project-not-found"],
  ["refused", "password-only"]
]);

export type Refusal =
  | "invitation-required"
  | "invitation-not-found"
  | "invitation-refused"
  | "project-not-found"
  | "password-only"
  | "unavailable";

export interface SignedIn {
  kind: "signed-in";
  /**
   * The studio's `Set-Cookie` headers for the new session.
   */
  cookies: string[];
}

export interface UsernameNeeded {
  kind: "username-needed";
  /**
   * Username to prefill, or `""` when the provider's name gives none.
   */
  suggestion: string;
}

export interface UsernameInvalid {
  kind: "username-invalid";
  reason: string;
}

export interface UsernameTaken {
  kind: "username-taken";
  username: string;
}

export interface Refused {
  kind: "refused";
  refusal: Refusal;
}

export type Admission = SignedIn | UsernameNeeded | Refused;

export type UsernameAdmission = SignedIn | UsernameInvalid | UsernameTaken | Refused;

export interface AdmissionsOptions {
  studio: StudioSignIn;
  identities: IdentityStore;
}

export class Admissions {
  #studio: StudioSignIn;
  #identities: IdentityStore;

  constructor(
    options: AdmissionsOptions
  ) {
    this.#studio = options.studio;
    this.#identities = options.identities;
  }

  async admit(
    identity: ExternalIdentity,
    destination: NextPath
  ): Promise<Admission> {
    const session = await this.#liveLink(identity);
    if (session === null) {
      return {
        kind: "username-needed",
        suggestion: suggestUsername(identity.suggestedUsername)
      };
    }
    if (!session.ok) {
      return refused(session.code);
    }
    this.#identities.link(identity, session.account);
    if (destination.projectPrefix === null) {
      return signedIn(session.cookies);
    }
    const joined = await this.#studio.signIn({
      username: session.account.username,
      entry: {
        destination,
        verifiedEmails: identity.verifiedEmails
      }
    });

    return signedIn(joined.ok ? joined.cookies : session.cookies);
  }

  async choose(
    identity: ExternalIdentity,
    typed: string,
    destination: NextPath
  ): Promise<UsernameAdmission> {
    let username: string;
    try {
      username = Username.parse(typed).value;
    }
    catch (error) {
      if (error instanceof InvalidUsernameError) {
        return {
          kind: "username-invalid",
          reason: error.message
        };
      }
      throw error;
    }

    const created = await this.#studio.signIn({
      username,
      create: true,
      entry: {
        destination,
        verifiedEmails: identity.verifiedEmails
      }
    });
    if (created.ok) {
      this.#identities.link(identity, created.account);

      return signedIn(created.cookies);
    }
    if (created.code === "username-taken") {
      return {
        kind: "username-taken",
        username
      };
    }

    return refused(created.code);
  }

  async #liveLink(
    identity: ExternalIdentity
  ): Promise<StudioSignInResult | null> {
    const account = this.#identities.find(identity) ??
      this.#identities.findByEmail(identity.verifiedEmails);
    if (account === null) {
      return null;
    }
    const session = await this.#studio.signIn({
      username: account.username
    });
    const stale = session.ok ?
      session.account.id !== account.id :
      session.code === "not-found";
    if (stale) {
      this.#identities.forget(account.id);

      return null;
    }

    return session;
  }
}

function signedIn(
  cookies: string[]
): SignedIn {
  return {
    kind: "signed-in",
    cookies
  };
}

function refused(
  code: ApiFailureCode
): Refused {
  return {
    kind: "refused",
    refusal: kRefusals.get(code) ?? "unavailable"
  };
}
