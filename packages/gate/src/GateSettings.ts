// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import { TRUSTED_SIGN_IN_SECRET_MIN_LENGTH } from "@jolly-pixel/server";
import * as z from "zod";

// Import Internal Dependencies
import {
  GATE_URL_PATH,
  type FooterLink
} from "./pages/pages.ts";
import { GitHubProvider } from "./providers/GitHubProvider.ts";
import { GoogleProvider } from "./providers/GoogleProvider.ts";
import type { OAuthProvider } from "./providers/OAuthProvider.ts";
import type { TrustProxy } from "./GateServer.ts";

// CONSTANTS
export const DEFAULT_GATE_PORT = 3100;
export const DEFAULT_GATE_HOST = "127.0.0.1";
export const DEFAULT_STUDIO_URL = "http://127.0.0.1:3000/";
export const DEFAULT_IDENTITY_DATABASE = "gate/identities.db";
const kHttpUrl = z.url({
  protocol: /^https?$/u
});
const kLinkTarget = z.string().refine(
  (value) => /^\/(?!\/)/u.test(value) || kHttpUrl.safeParse(value).success,
  "expected a path on the public origin or an http(s) URL"
);
const kCommaList = z.string().transform(
  (value) => value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "")
);
const kBoolean = z.enum(["true", "false"]).transform(
  (value) => value === "true"
);
const kEnvironmentSchema = z.object({
  JOLLY_GATE_PORT: z.coerce
    .number()
    .int()
    .min(0)
    .max(65_535)
    .default(DEFAULT_GATE_PORT),
  JOLLY_GATE_HOST: z.string().default(DEFAULT_GATE_HOST),
  JOLLY_GATE_PUBLIC_URL: kHttpUrl,
  JOLLY_GATE_STUDIO_URL: kHttpUrl.default(DEFAULT_STUDIO_URL),
  JOLLY_GATE_DATABASE: z.string().trim().default(DEFAULT_IDENTITY_DATABASE),
  JOLLY_GATE_TRUST_PROXY: z.union([
    kBoolean,
    kCommaList
  ]).default(false),
  JOLLY_TRUSTED_SIGN_IN_SECRET: z.string().min(
    TRUSTED_SIGN_IN_SECRET_MIN_LENGTH,
    `the trusted sign-in secret needs ${TRUSTED_SIGN_IN_SECRET_MIN_LENGTH} characters or more`
  ),
  JOLLY_GATE_GITHUB_CLIENT_ID: z.string().optional(),
  JOLLY_GATE_GITHUB_CLIENT_SECRET: z.string().optional(),
  JOLLY_GATE_GOOGLE_CLIENT_ID: z.string().optional(),
  JOLLY_GATE_GOOGLE_CLIENT_SECRET: z.string().optional(),
  JOLLY_GATE_TERMS_URL: kLinkTarget.optional(),
  JOLLY_GATE_PRIVACY_URL: kLinkTarget.optional()
})
  .refine(
    (env) => (env.JOLLY_GATE_GITHUB_CLIENT_ID === undefined) ===
      (env.JOLLY_GATE_GITHUB_CLIENT_SECRET === undefined),
    "set both JOLLY_GATE_GITHUB_CLIENT_ID and JOLLY_GATE_GITHUB_CLIENT_SECRET, or neither"
  )
  .refine(
    (env) => (env.JOLLY_GATE_GOOGLE_CLIENT_ID === undefined) ===
      (env.JOLLY_GATE_GOOGLE_CLIENT_SECRET === undefined),
    "set both JOLLY_GATE_GOOGLE_CLIENT_ID and JOLLY_GATE_GOOGLE_CLIENT_SECRET, or neither"
  );

export interface ProviderCredentials {
  clientId: string;
  clientSecret: string;
}

export interface GateSettingsData {
  port: number;
  host: string;
  publicUrl: URL;
  studioUrl: URL;
  database: string;
  trustedSignInSecret: string;
  trustProxy?: TrustProxy;
  github?: ProviderCredentials;
  google?: ProviderCredentials;
  footerLinks?: readonly FooterLink[];
}

export class GateSettings {
  readonly port: number;
  readonly host: string;
  readonly publicUrl: URL;
  readonly studioUrl: URL;
  readonly trustedSignInSecret: string;
  readonly trustProxy: TrustProxy;
  readonly footerLinks: readonly FooterLink[];

  #database: string;
  #github: ProviderCredentials | null;
  #google: ProviderCredentials | null;

  static parse(
    env: Record<string, string | undefined>
  ): GateSettings {
    const result = kEnvironmentSchema.safeParse(
      Object.fromEntries(
        Object.entries(env).filter(([, value]) => value?.trim() !== "")
      )
    );
    if (!result.success) {
      throw new TypeError(
        `The gate environment is invalid:\n${z.prettifyError(result.error)}`
      );
    }
    const data = result.data;

    return new GateSettings({
      port: data.JOLLY_GATE_PORT,
      host: data.JOLLY_GATE_HOST,
      publicUrl: new URL(data.JOLLY_GATE_PUBLIC_URL),
      studioUrl: new URL(data.JOLLY_GATE_STUDIO_URL),
      database: data.JOLLY_GATE_DATABASE,
      trustedSignInSecret: data.JOLLY_TRUSTED_SIGN_IN_SECRET,
      trustProxy: data.JOLLY_GATE_TRUST_PROXY,
      github: credentials(data.JOLLY_GATE_GITHUB_CLIENT_ID, data.JOLLY_GATE_GITHUB_CLIENT_SECRET),
      google: credentials(data.JOLLY_GATE_GOOGLE_CLIENT_ID, data.JOLLY_GATE_GOOGLE_CLIENT_SECRET),
      footerLinks: [
        { label: "Terms of use", href: data.JOLLY_GATE_TERMS_URL },
        { label: "Privacy policy", href: data.JOLLY_GATE_PRIVACY_URL }
      ].filter((link): link is FooterLink => link.href !== undefined)
    });
  }

  constructor(
    data: GateSettingsData
  ) {
    this.port = data.port;
    this.host = data.host;
    this.publicUrl = new URL(data.publicUrl.origin);
    this.studioUrl = new URL(data.studioUrl);
    this.trustedSignInSecret = data.trustedSignInSecret;
    this.trustProxy = structuredClone(data.trustProxy ?? false);
    this.footerLinks = (data.footerLinks ?? []).map((link) => {
      return { ...link };
    });
    this.#database = data.database;
    this.#github = data.github === undefined ? null : { ...data.github };
    this.#google = data.google === undefined ? null : { ...data.google };
  }

  get secure(): boolean {
    return this.publicUrl.protocol === "https:";
  }

  database(
    base: string
  ): string {
    return path.resolve(base, this.#database);
  }

  callbackUrl(
    providerId: string
  ): string {
    return new URL(`.${GATE_URL_PATH}${providerId}/callback`, this.publicUrl).href;
  }

  * providers(): IterableIterator<OAuthProvider> {
    if (this.#github !== null) {
      yield new GitHubProvider({
        ...this.#github,
        redirectUri: this.callbackUrl("github")
      });
    }
    if (this.#google !== null) {
      yield new GoogleProvider({
        ...this.#google,
        redirectUri: this.callbackUrl("google")
      });
    }
  }
}

function credentials(
  clientId: string | undefined,
  clientSecret: string | undefined
): ProviderCredentials | undefined {
  return clientId === undefined || clientSecret === undefined ?
    undefined :
    {
      clientId,
      clientSecret
    };
}
