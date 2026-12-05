// Import Third-party Dependencies
import { ACCOUNTS_URL_PATH } from "@jolly-pixel/accounts";
import {
  TRUSTED_SIGN_IN_ROUTES,
  trustedSignInReplySchema,
  type ProjectTrustedSignInBody,
  type TrustedSignInReply
} from "@jolly-pixel/server";
import * as z from "zod";

// Import Internal Dependencies
import { StudioSignInError } from "./errors/StudioSignInError.ts";
import { projectPrefix } from "./nextPath.ts";

// CONSTANTS
const kRequestTimeoutMs = 10_000;
const kFailureSchema = z.object({
  code: z.string()
});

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
   * Whether browsers reach the studio over https, so the session cookie is
   * `Secure`.
   */
  secure: boolean;
}

export type StudioSignInResult =
  | {
    ok: true;
    reply: TrustedSignInReply;
    cookie: string;
  }
  | {
    ok: false;
    status: number;
    code: string;
  };

export class StudioSignIn {
  #studioUrl: URL;
  #secret: string;
  #secure: boolean;

  constructor(
    options: StudioSignInOptions
  ) {
    this.#studioUrl = new URL(options.studioUrl);
    this.#secret = options.secret;
    this.#secure = options.secure;
  }

  async signIn(
    body: ProjectTrustedSignInBody,
    nextPath = "/"
  ): Promise<StudioSignInResult> {
    const prefix = projectPrefix(nextPath);
    const { invitation, ...serverWide } = body;
    const sent = prefix === null || invitation === undefined ? serverWide : body;
    const route = `${prefix ?? "/"}${ACCOUNTS_URL_PATH.slice(1)}`;
    const url = new URL(`.${route}${TRUSTED_SIGN_IN_ROUTES.signIn.path}`, this.#studioUrl);
    let response: Response;
    try {
      response = await fetch(url, {
        method: TRUSTED_SIGN_IN_ROUTES.signIn.method,
        headers: {
          authorization: `Bearer ${this.#secret}`,
          "content-type": "application/json",
          "x-forwarded-proto": this.#secure ? "https" : "http"
        },
        body: JSON.stringify(sent),
        redirect: "error",
        signal: AbortSignal.timeout(kRequestTimeoutMs)
      });
    }
    catch (error) {
      throw new StudioSignInError("the studio did not answer", { cause: error });
    }
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        code: kFailureSchema.safeParse(json).data?.code ?? "unknown"
      };
    }
    const reply = trustedSignInReplySchema.safeParse(json);
    const cookie = response.headers.get("set-cookie");
    if (!reply.success || cookie === null) {
      throw new StudioSignInError("the studio sent an unexpected reply");
    }

    return {
      ok: true,
      reply: reply.data,
      cookie
    };
  }
}
