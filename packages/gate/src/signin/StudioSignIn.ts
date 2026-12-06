// Import Third-party Dependencies
import { ACCOUNTS_URL_PATH } from "@jolly-pixel/accounts";
import {
  TRUSTED_SIGN_IN_ROUTES,
  apiFailureSchema,
  trustedSignInReplySchema,
  type ApiFailureCode,
  type ProjectTrustedSignInBody
} from "@jolly-pixel/server";
import * as z from "zod";

// Import Internal Dependencies
import type { LinkedAccount } from "../identity/ExternalIdentity.ts";
import { NextPath } from "./NextPath.ts";

// CONSTANTS
const kRequestTimeoutMs = 10_000;
const kFailureSchema = z.object({
  code: apiFailureSchema.shape.code
});
const kStudioRoot: StudioEntry = {
  destination: NextPath.HOME,
  verifiedEmails: []
};

export interface StudioSignInOptions {
  /**
   * Address the portal reaches the studio at, usually on the loopback
   * interface.
   */
  studioUrl: URL;
  /**
   * The studio's `JOLLY_TRUSTED_SIGN_IN_SECRET`.
   */
  secret: string;
  /**
   * Origin browsers reach the studio at; over https, the session cookie is
   * `Secure`.
   */
  publicUrl: URL;
}

export interface StudioEntry {
  /**
   * Page the person is heading to; a project page signs in through that
   * project, with the invitation it carries.
   */
  destination: NextPath;
  /**
   * Emails the provider vouches for, sent along with an invitation.
   */
  verifiedEmails: readonly string[];
}

export interface StudioSignInRequest {
  username: string;
  /**
   * Create the account under `username`; the studio refuses with
   * `username-taken` when it exists.
   * @default false
   */
  create?: boolean;
  /**
   * @default the studio root, without invitation
   */
  entry?: StudioEntry;
}

export type StudioSignInResult =
  | {
    ok: true;
    account: LinkedAccount;
    /**
     * The studio's `Set-Cookie` headers for the new session.
     */
    cookies: string[];
  }
  | {
    ok: false;
    code: ApiFailureCode;
  };

export class StudioSignIn {
  #studioUrl: URL;
  #secret: string;
  #forwardedProto: "http" | "https";

  constructor(
    options: StudioSignInOptions
  ) {
    this.#studioUrl = new URL(options.studioUrl);
    this.#secret = options.secret;
    this.#forwardedProto = options.publicUrl.protocol === "https:" ? "https" : "http";
  }

  async signIn(
    request: StudioSignInRequest
  ): Promise<StudioSignInResult> {
    const { destination, verifiedEmails } = request.entry ?? kStudioRoot;
    const body: ProjectTrustedSignInBody = {
      username: request.username,
      create: request.create ?? false
    };
    if (destination.invitationToken !== null) {
      body.invitation = {
        token: destination.invitationToken,
        emails: [...verifiedEmails]
      };
    }
    const route = `${destination.projectPrefix ?? "/"}${ACCOUNTS_URL_PATH.slice(1)}`;
    const url = new URL(`.${route}${TRUSTED_SIGN_IN_ROUTES.signIn.path}`, this.#studioUrl);
    let response: Response;
    try {
      response = await fetch(url, {
        method: TRUSTED_SIGN_IN_ROUTES.signIn.method,
        headers: {
          authorization: `Bearer ${this.#secret}`,
          "content-type": "application/json",
          "x-forwarded-proto": this.#forwardedProto
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(kRequestTimeoutMs)
      });
    }
    catch {
      return {
        ok: false,
        code: "unknown"
      };
    }
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        code: kFailureSchema.safeParse(json).data?.code ?? "unknown"
      };
    }
    const reply = trustedSignInReplySchema.safeParse(json);
    const cookies = response.headers.getSetCookie();
    if (!reply.success || cookies.length === 0) {
      return {
        ok: false,
        code: "unknown"
      };
    }

    return {
      ok: true,
      account: {
        id: reply.data.account.id,
        username: reply.data.account.username
      },
      cookies
    };
  }
}
