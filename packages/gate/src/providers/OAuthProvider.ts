// Import Node.js Dependencies
import {
  createHash,
  randomBytes
} from "node:crypto";

// Import Third-party Dependencies
import type * as z from "zod";

// Import Internal Dependencies
import type { ExternalIdentity } from "../identity/ExternalIdentity.ts";
import { ProviderError } from "./errors/ProviderError.ts";

// CONSTANTS
const kRequestTimeoutMs = 10_000;
const kUserAgent = "jolly-pixel-gate";

export interface AuthorizationRequest {
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
  /**
   * Callback URL registered with the provider, where it sends the browser
   * back with the authorization code.
   */
  redirectUri: string;
}

export interface OAuthProvider {
  readonly id: string;
  readonly label: string;
  authorizationUrl(request: AuthorizationRequest): URL;
  identify(code: string, request: AuthorizationRequest): Promise<ExternalIdentity>;
}

export function createAuthorizationRequest(): AuthorizationRequest {
  return {
    state: randomToken(),
    nonce: randomToken(),
    codeVerifier: randomToken()
  };
}

export function codeChallenge(
  codeVerifier: string
): string {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function postForm<TSchema extends z.ZodType>(
  url: string,
  form: Record<string, string>,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  return requestJson(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams(form).toString()
  }, schema);
}

export async function getJson<TSchema extends z.ZodType>(
  url: string,
  accessToken: string,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  return requestJson(url, {
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`
    }
  }, schema);
}

async function requestJson<TSchema extends z.ZodType>(
  url: string,
  init: RequestInit,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "user-agent": kUserAgent,
        ...init.headers
      },
      redirect: "error",
      signal: AbortSignal.timeout(kRequestTimeoutMs)
    });
  }
  catch (error) {
    throw new ProviderError(`${new URL(url).host} did not answer`, { cause: error });
  }
  if (!response.ok) {
    throw new ProviderError(`${new URL(url).host} answered ${response.status}`);
  }
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new ProviderError(`${new URL(url).host} sent an unexpected reply`, {
      cause: parsed.error
    });
  }

  return parsed.data;
}
