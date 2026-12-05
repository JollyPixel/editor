// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import type { ExternalIdentity } from "../identity/ExternalIdentity.ts";
import { ProviderError } from "./errors/ProviderError.ts";
import {
  codeChallenge,
  postForm,
  type AuthorizationRequest,
  type OAuthClient,
  type OAuthProvider
} from "./OAuthProvider.ts";

// CONSTANTS
export const GOOGLE_ENDPOINTS: GoogleEndpoints = {
  authorize: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  issuers: [
    "https://accounts.google.com",
    "accounts.google.com"
  ]
};
const kScope = "openid email profile";
const kTokenSchema = z.object({
  id_token: z.string().min(1)
});
const kClaimsSchema = z.object({
  iss: z.string(),
  aud: z.union([z.string(), z.array(z.string())]),
  sub: z.string().min(1),
  exp: z.number(),
  nonce: z.string().optional(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  given_name: z.string().optional(),
  name: z.string().optional()
});

export interface GoogleEndpoints {
  authorize: string;
  token: string;
  /**
   * Values the `iss` claim of an ID token may take.
   */
  issuers: readonly string[];
}

export interface GoogleProviderOptions extends OAuthClient {
  /**
   * @default GOOGLE_ENDPOINTS
   */
  endpoints?: GoogleEndpoints;
}

export class GoogleProvider implements OAuthProvider {
  readonly id = "google";
  readonly label = "Google";

  #client: OAuthClient;
  #endpoints: GoogleEndpoints;

  constructor(
    options: GoogleProviderOptions
  ) {
    this.#client = {
      clientId: options.clientId,
      clientSecret: options.clientSecret,
      redirectUri: options.redirectUri
    };
    const endpoints = options.endpoints ?? GOOGLE_ENDPOINTS;
    this.#endpoints = {
      ...endpoints,
      issuers: [...endpoints.issuers]
    };
  }

  authorizationUrl(
    request: AuthorizationRequest
  ): URL {
    const url = new URL(this.#endpoints.authorize);
    url.search = new URLSearchParams({
      client_id: this.#client.clientId,
      redirect_uri: this.#client.redirectUri,
      response_type: "code",
      scope: kScope,
      state: request.state,
      nonce: request.nonce,
      code_challenge: codeChallenge(request.codeVerifier),
      code_challenge_method: "S256",
      prompt: "select_account"
    }).toString();

    return url;
  }

  async identify(
    code: string,
    request: AuthorizationRequest
  ): Promise<ExternalIdentity> {
    const { id_token: idToken } = await postForm(
      this.#endpoints.token,
      {
        code,
        client_id: this.#client.clientId,
        client_secret: this.#client.clientSecret,
        redirect_uri: this.#client.redirectUri,
        grant_type: "authorization_code",
        code_verifier: request.codeVerifier
      },
      kTokenSchema
    );
    const claims = this.#verifiedClaims(idToken, request);
    const email = claims.email?.toLowerCase();

    return {
      provider: this.id,
      subject: claims.sub,
      verifiedEmails: email !== undefined && claims.email_verified === true ?
        [email] :
        [],
      suggestedUsername: claims.given_name ?? email?.split("@")[0] ?? claims.name ?? ""
    };
  }

  #verifiedClaims(
    idToken: string,
    request: AuthorizationRequest
  ): z.infer<typeof kClaimsSchema> {
    const parsed = kClaimsSchema.safeParse(decodePayload(idToken));
    if (!parsed.success) {
      throw new ProviderError("Google sent an unreadable ID token", {
        cause: parsed.error
      });
    }
    const claims = parsed.data;
    const audiences = [claims.aud].flat();
    if (!this.#endpoints.issuers.includes(claims.iss)) {
      throw new ProviderError(`the ID token comes from "${claims.iss}"`);
    }
    if (!audiences.includes(this.#client.clientId)) {
      throw new ProviderError("the ID token was issued for another client");
    }
    if (claims.exp * 1000 <= Date.now()) {
      throw new ProviderError("the ID token has expired");
    }
    if (claims.nonce !== request.nonce) {
      throw new ProviderError("the ID token answers another sign-in");
    }

    return claims;
  }
}

function decodePayload(
  idToken: string
): unknown {
  const [, payload] = idToken.split(".");
  try {
    return JSON.parse(Buffer.from(payload ?? "", "base64url").toString("utf8"));
  }
  catch {
    return null;
  }
}
