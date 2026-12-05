// Import Node.js Dependencies
import { createHash } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";

// Import Internal Dependencies
import {
  randomToken,
  type GitHubEndpoints,
  type GoogleEndpoints
} from "../../src/index.ts";

// CONSTANTS
export const CLIENT_ID = "gate-client";
export const CLIENT_SECRET = "gate-client-secret";

export interface GitHubAccount {
  id: number;
  login: string;
  emails?: Array<{ email: string; verified: boolean; }>;
}

export interface GoogleAccount {
  sub: string;
  email?: string;
  email_verified?: boolean;
  given_name?: string;
  claims?: Record<string, unknown>;
}

interface Grant {
  account: GitHubAccount | GoogleAccount;
  challenge: string;
  nonce: string | null;
  redirectUri: string;
}

export class FakeProviders implements AsyncDisposable {
  static async listen(): Promise<FakeProviders> {
    const providers = new FakeProviders();
    await new Promise<void>((resolve) => {
      providers.#server.listen(0, "127.0.0.1", resolve);
    });

    return providers;
  }

  #server = http.createServer((request, response) => {
    this.#handle(request, response).catch((error: unknown) => {
      response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      response.end(String(error));
    });
  });
  #grants = new Map<string, Grant>();
  #tokens = new Map<string, GitHubAccount>();

  get url(): URL {
    const { port } = this.#server.address() as AddressInfo;

    return new URL(`http://127.0.0.1:${port}/`);
  }

  get github(): GitHubEndpoints {
    return {
      authorize: new URL("github/authorize", this.url).href,
      token: new URL("github/token", this.url).href,
      api: new URL("github/api/", this.url).href
    };
  }

  get google(): GoogleEndpoints {
    return {
      authorize: new URL("google/authorize", this.url).href,
      token: new URL("google/token", this.url).href,
      issuers: [this.url.origin]
    };
  }

  approve(
    location: string,
    account: GitHubAccount | GoogleAccount
  ): URL {
    const authorize = new URL(location);
    const params = authorize.searchParams;
    if (params.get("client_id") !== CLIENT_ID || params.get("code_challenge_method") !== "S256") {
      throw new Error(`unexpected authorization request ${location}`);
    }
    const code = randomToken();
    const redirectUri = params.get("redirect_uri") ?? "";
    this.#grants.set(code, {
      account,
      challenge: params.get("code_challenge") ?? "",
      nonce: params.get("nonce"),
      redirectUri
    });
    const callback = new URL(redirectUri);
    callback.searchParams.set("code", code);
    callback.searchParams.set("state", params.get("state") ?? "");

    return callback;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    this.#server.closeAllConnections();
    await new Promise((resolve) => {
      this.#server.close(resolve);
    });
  }

  async #handle(
    request: http.IncomingMessage,
    response: http.ServerResponse
  ): Promise<void> {
    const url = new URL(request.url ?? "/", this.url);
    switch (`${request.method} ${url.pathname}`) {
      case "POST /github/token": {
        const grant = this.#redeem(new URLSearchParams(await text(request)));
        const token = randomToken();
        if (grant !== null) {
          this.#tokens.set(token, grant.account as GitHubAccount);
        }

        return send(response, grant === null ? { error: "bad_verification_code" } : { access_token: token });
      }
      case "GET /github/api/user":
      case "GET /github/api/user/emails": {
        const account = this.#tokens.get((request.headers.authorization ?? "").replace("Bearer ", ""));
        if (account === undefined) {
          return send(response, { message: "Bad credentials" }, 401);
        }

        return send(response, url.pathname.endsWith("emails") ?
          account.emails ?? [] :
          { id: account.id, login: account.login });
      }
      case "POST /google/token": {
        const grant = this.#redeem(new URLSearchParams(await text(request)));
        if (grant === null) {
          return send(response, { error: "invalid_grant" }, 400);
        }

        return send(response, { id_token: this.#idToken(grant) });
      }
      default:
        return send(response, { error: "not_found" }, 404);
    }
  }

  #redeem(
    form: URLSearchParams
  ): Grant | null {
    const code = form.get("code") ?? "";
    const grant = this.#grants.get(code);
    this.#grants.delete(code);
    const verifier = form.get("code_verifier") ?? "";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    if (
      grant === undefined ||
      form.get("client_id") !== CLIENT_ID ||
      form.get("client_secret") !== CLIENT_SECRET ||
      form.get("redirect_uri") !== grant.redirectUri ||
      challenge !== grant.challenge
    ) {
      return null;
    }

    return grant;
  }

  #idToken(
    grant: Grant
  ): string {
    const { claims, ...account } = grant.account as GoogleAccount;
    const payload = {
      iss: this.url.origin,
      aud: CLIENT_ID,
      exp: Math.floor(Date.now() / 1000) + 3600,
      nonce: grant.nonce,
      ...account,
      ...claims
    };

    return `${encode({ alg: "RS256" })}.${encode(payload)}.signature`;
  }
}

function send(
  response: http.ServerResponse,
  body: unknown,
  status = 200
): void {
  response.writeHead(status, {
    "content-type": "application/json"
  });
  response.end(JSON.stringify(body));
}

function encode(
  value: unknown
): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
