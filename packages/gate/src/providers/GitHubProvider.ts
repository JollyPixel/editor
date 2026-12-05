// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import type { ExternalIdentity } from "../identity/ExternalIdentity.ts";
import {
  codeChallenge,
  getJson,
  postForm,
  type AuthorizationRequest,
  type OAuthClient,
  type OAuthProvider
} from "./OAuthProvider.ts";

// CONSTANTS
export const GITHUB_ENDPOINTS: GitHubEndpoints = {
  authorize: "https://github.com/login/oauth/authorize",
  token: "https://github.com/login/oauth/access_token",
  api: "https://api.github.com/"
};
const kScope = "read:user user:email";
const kTokenSchema = z.object({
  access_token: z.string().min(1)
});
const kUserSchema = z.object({
  id: z.number().int(),
  login: z.string()
});
const kEmailsSchema = z.array(z.object({
  email: z.string(),
  verified: z.boolean()
}));

export interface GitHubEndpoints {
  authorize: string;
  token: string;
  /**
   * Base URL of the REST API, ending with a slash.
   */
  api: string;
}

export interface GitHubProviderOptions extends OAuthClient {
  /**
   * Endpoints of a GitHub Enterprise Server.
   * @default GITHUB_ENDPOINTS
   */
  endpoints?: GitHubEndpoints;
}

export class GitHubProvider implements OAuthProvider {
  readonly id = "github";
  readonly label = "GitHub";

  #client: OAuthClient;
  #endpoints: GitHubEndpoints;

  constructor(
    options: GitHubProviderOptions
  ) {
    this.#client = {
      clientId: options.clientId,
      clientSecret: options.clientSecret,
      redirectUri: options.redirectUri
    };
    this.#endpoints = {
      ...(options.endpoints ?? GITHUB_ENDPOINTS)
    };
  }

  authorizationUrl(
    request: AuthorizationRequest
  ): URL {
    const url = new URL(this.#endpoints.authorize);
    url.search = new URLSearchParams({
      client_id: this.#client.clientId,
      redirect_uri: this.#client.redirectUri,
      scope: kScope,
      state: request.state,
      code_challenge: codeChallenge(request.codeVerifier),
      code_challenge_method: "S256"
    }).toString();

    return url;
  }

  async identify(
    code: string,
    request: AuthorizationRequest
  ): Promise<ExternalIdentity> {
    const { access_token: accessToken } = await postForm(
      this.#endpoints.token,
      {
        client_id: this.#client.clientId,
        client_secret: this.#client.clientSecret,
        code,
        redirect_uri: this.#client.redirectUri,
        code_verifier: request.codeVerifier
      },
      kTokenSchema
    );
    const [user, emails] = await Promise.all([
      getJson(new URL("user", this.#endpoints.api).href, accessToken, kUserSchema),
      getJson(new URL("user/emails", this.#endpoints.api).href, accessToken, kEmailsSchema)
    ]);

    return {
      provider: this.id,
      subject: String(user.id),
      verifiedEmails: emails
        .filter((email) => email.verified)
        .map((email) => email.email.toLowerCase()),
      suggestedUsername: user.login
    };
  }
}
