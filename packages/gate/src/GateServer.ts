// Import Node.js Dependencies
import type { AddressInfo } from "node:net";

// Import Third-party Dependencies
import rateLimit from "@fastify/rate-limit";
import {
  parseCookie,
  stringifySetCookie
} from "cookie";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest
} from "fastify";

// Import Internal Dependencies
import {
  GATE_ROUTES,
  GATE_URL_PATH
} from "./GateRoutes.ts";
import type { ExternalIdentity } from "./identity/ExternalIdentity.ts";
import type { IdentityStore } from "./identity/IdentityStore.ts";
import { ProviderError } from "./providers/errors/ProviderError.ts";
import {
  createAuthorizationRequest,
  type OAuthProvider
} from "./providers/OAuthProvider.ts";
import type { PageBundle } from "./pages/PageBundle.ts";
import type {
  FooterLink,
  PageView
} from "./pages/PageContent.ts";
import {
  failurePage,
  landingPage,
  relayPage,
  usernamePage,
  type Failure
} from "./pages/pages.ts";
import { Admissions } from "./signin/Admissions.ts";
import { NextPath } from "./signin/NextPath.ts";
import {
  PendingSignIns,
  type PendingSignIn,
  type PendingSignInAt,
  type PendingStage
} from "./signin/PendingSignIns.ts";
import type { StudioSignIn } from "./signin/StudioSignIn.ts";

// CONSTANTS
export const GATE_PASS_COOKIE = "jolly_gate";
const kPendingCookie = "jolly_gate_flow";
const kDefaultFlowTimeoutMs = 10 * 60_000;
const kPassMaxAgeSeconds = 15 * 60;
const kFormBodyLimit = 4096;
const kDefaultRequestsPerMinute = 60;
const kTooManyRequests = 429;
const kServerError = 500;
const kRateLimited = {
  config: {
    rateLimit: {}
  }
};
const kAssetCacheControl = "public, max-age=31536000, immutable";
const kContentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src data:",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'"
].join("; ");

interface ProviderRoute {
  Params: {
    provider: string;
  };
  Querystring: Record<string, string | string[] | undefined>;
}

interface NextRoute {
  Querystring: {
    next?: string;
  };
}

interface AssetRoute {
  Params: {
    name: string;
  };
}

interface UsernameRoute {
  Body: Record<string, string | undefined>;
}

export type TrustProxy = boolean | string | string[];

export interface GateServerOptions {
  /**
   * Origin browsers reach the studio and the portal at, such as
   * `https://studio.example.com`.
   */
  publicUrl: URL;
  studio: StudioSignIn;
  identities: IdentityStore;
  providers: Iterable<OAuthProvider>;
  /**
   * The built sign-in page, from `PageBundle.read()`.
   */
  pages: PageBundle;
  /**
   * How long someone has to come back from a provider and to pick a username,
   * in milliseconds.
   * @default 600_000
   */
  flowTimeout?: number;
  /**
   * Links shown at the bottom of every page, such as the terms of use and
   * the privacy policy.
   * @default []
   */
  footerLinks?: readonly FooterLink[];
  /**
   * Requests one client address may send to each route per minute.
   * @default 60
   */
  requestsPerMinute?: number;
  /**
   * Behind a reverse proxy, trust it for the client address, or every
   * visitor shares the proxy's address and its request budget.
   * @default false
   */
  trustProxy?: TrustProxy;
}

export class GateServer implements AsyncDisposable {
  readonly app: FastifyInstance;

  #publicUrl: URL;
  #identities: IdentityStore;
  #admissions: Admissions;
  #providers: Map<string, OAuthProvider>;
  #pages: PageBundle;
  #pending: PendingSignIns;
  #pendingMaxAge: number;
  #footerLinks: FooterLink[];

  constructor(
    options: GateServerOptions
  ) {
    const timeout = options.flowTimeout ?? kDefaultFlowTimeoutMs;
    this.#publicUrl = new URL(options.publicUrl.origin);
    this.#identities = options.identities;
    this.#admissions = new Admissions({
      studio: options.studio,
      identities: options.identities
    });
    this.#providers = new Map(
      [...options.providers].map((provider) => [provider.id, provider])
    );
    this.#pages = options.pages;
    this.#pending = new PendingSignIns({ timeout });
    this.#pendingMaxAge = Math.floor(timeout / 1000);
    this.#footerLinks = (options.footerLinks ?? []).map((link) => {
      return { ...link };
    });
    const app = Fastify({
      trustProxy: options.trustProxy ?? false
    });
    app.setErrorHandler((error: FastifyError, _request, reply) => {
      if (error.statusCode === kTooManyRequests) {
        return this.#fail(reply, { reason: "too-many-requests" });
      }
      if (error.statusCode !== undefined && error.statusCode < kServerError) {
        throw error;
      }

      return this.#fail(reply, { reason: "unavailable" });
    });
    void app.register(rateLimit, {
      global: false,
      max: options.requestsPerMinute ?? kDefaultRequestsPerMinute,
      timeWindow: 60_000
    });
    this.app = app;
    this.app.after(() => this.#routes());
  }

  async listen(
    port: number,
    host: string
  ): Promise<URL> {
    await this.app.listen({
      port,
      host
    });
    const address = this.app.server.address() as AddressInfo;

    return new URL(`http://${host}:${address.port}/`);
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.app.close();
    this.#identities.close();
  }

  #routes(): void {
    this.app.addContentTypeParser(
      "application/x-www-form-urlencoded",
      {
        parseAs: "string",
        bodyLimit: kFormBodyLimit
      },
      (_request, body, done) => {
        done(null, Object.fromEntries(new URLSearchParams(String(body))));
      }
    );

    this.app.get<NextRoute>(GATE_ROUTES.landing, kRateLimited, async(request, reply) => this.#page(
      reply,
      200,
      landingPage(this.#providers.values(), NextPath.parse(request.query.next))
    ));

    this.app.get<AssetRoute>(GATE_ROUTES.asset, async(request, reply) => {
      const asset = this.#pages.asset(request.params.name);
      if (asset === undefined) {
        return reply.code(404).send();
      }

      return reply
        .header("content-type", asset.contentType)
        .header("cache-control", kAssetCacheControl)
        .header("x-content-type-options", "nosniff")
        .send(asset.bytes);
    });

    this.app.get<NextRoute>(GATE_ROUTES.local, kRateLimited, async(request, reply) => reply
      .header("set-cookie", this.#cookie(GATE_PASS_COOKIE, "local", kPassMaxAgeSeconds, "/"))
      .header("cache-control", "no-store")
      .redirect(NextPath.parse(request.query.next).value, 303));

    this.app.get<ProviderRoute>(
      GATE_ROUTES.start,
      kRateLimited,
      async(request, reply) => this.#start(request, reply)
    );

    this.app.get<ProviderRoute>(
      GATE_ROUTES.callback,
      kRateLimited,
      async(request, reply) => this.#callback(request, reply)
    );

    this.app.post<UsernameRoute>(
      GATE_ROUTES.username,
      kRateLimited,
      async(request, reply) => this.#chooseUsername(request, reply)
    );
  }

  #start(
    request: FastifyRequest<ProviderRoute>,
    reply: FastifyReply
  ): FastifyReply {
    const provider = this.#providers.get(request.params.provider);
    const destination = NextPath.parse(request.query.next);
    if (provider === undefined) {
      return this.#fail(reply, { reason: "unknown-provider" }, destination);
    }
    const authorization = createAuthorizationRequest();

    return this.#openPending(reply, {
      stage: "provider",
      provider,
      request: authorization,
      destination
    })
      .header("cache-control", "no-store")
      .redirect(provider.authorizationUrl(authorization).href, 303);
  }

  async #callback(
    request: FastifyRequest<ProviderRoute>,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const flow = this.#pendingAt(request, "provider");
    this.#endPending(request, reply);
    const { code, state } = request.query;
    if (
      flow === null ||
      flow.provider.id !== request.params.provider ||
      state !== flow.request.state
    ) {
      return this.#fail(reply, { reason: "sign-in-expired" });
    }
    const { provider, destination } = flow;
    if (typeof code !== "string" || code === "") {
      return this.#fail(reply, { reason: "sign-in-cancelled", provider: provider.label }, destination);
    }

    let identity: ExternalIdentity;
    try {
      identity = await provider.identify(code, flow.request);
    }
    catch (error) {
      if (error instanceof ProviderError) {
        return this.#fail(reply, { reason: "provider-failed", provider: provider.label }, destination);
      }
      throw error;
    }

    const admission = await this.#admissions.admit(identity, destination);
    switch (admission.kind) {
      case "signed-in":
        return this.#page(reply.header("set-cookie", admission.cookies), 200, relayPage(destination));
      case "username-needed":
        return this.#page(
          this.#openPending(reply, {
            stage: "username",
            provider,
            identity,
            destination
          }),
          200,
          usernamePage({
            provider: provider.label,
            username: admission.suggestion
          })
        );
      case "refused":
        return this.#fail(reply, { reason: admission.refusal }, destination);
      default:
        return admission satisfies never;
    }
  }

  async #chooseUsername(
    request: FastifyRequest<UsernameRoute>,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    if (request.headers.origin !== this.#publicUrl.origin) {
      return this.#fail(reply, { reason: "foreign-form" });
    }
    const choice = this.#pendingAt(request, "username");
    if (choice === null) {
      return this.#fail(this.#endPending(request, reply), { reason: "sign-in-expired" });
    }
    const { provider, identity, destination } = choice;
    const typed = request.body?.username ?? "";
    const admission = await this.#admissions.choose(identity, typed, destination);
    switch (admission.kind) {
      case "username-invalid":
        return this.#page(reply, 400, usernamePage({
          provider: provider.label,
          username: typed,
          rejection: admission
        }));
      case "username-taken":
        return this.#page(reply, 409, usernamePage({
          provider: provider.label,
          username: typed,
          rejection: admission
        }));
      case "signed-in":
        return this.#endPending(request, reply)
          .header("set-cookie", admission.cookies)
          .header("cache-control", "no-store")
          .redirect(destination.value, 303);
      case "refused":
        return this.#fail(this.#endPending(request, reply), { reason: admission.refusal }, destination);
      default:
        return admission satisfies never;
    }
  }

  #fail(
    reply: FastifyReply,
    failure: Failure,
    destination?: NextPath
  ): FastifyReply {
    const { status, view } = failurePage(failure, destination);

    return this.#page(reply, status, view);
  }

  #page(
    reply: FastifyReply,
    status: number,
    view: PageView
  ): FastifyReply {
    return reply
      .code(status)
      .header("content-type", "text/html; charset=utf-8")
      .header("content-security-policy", kContentSecurityPolicy)
      .header("referrer-policy", "same-origin")
      .header("cache-control", "no-store")
      .send(this.#pages.document({
        view,
        footerLinks: this.#footerLinks
      }));
  }

  #pendingAt<TStage extends PendingStage>(
    request: FastifyRequest,
    stage: TStage
  ): PendingSignInAt<TStage> | null {
    return this.#pending.peek(readCookie(request, kPendingCookie), stage);
  }

  #openPending(
    reply: FastifyReply,
    pending: PendingSignIn
  ): FastifyReply {
    const ticket = this.#pending.open(pending);

    return reply.header("set-cookie", this.#cookie(kPendingCookie, ticket, this.#pendingMaxAge));
  }

  #endPending(
    request: FastifyRequest,
    reply: FastifyReply
  ): FastifyReply {
    this.#pending.close(readCookie(request, kPendingCookie));

    return reply.header("set-cookie", this.#cookie(kPendingCookie, "", 0));
  }

  #cookie(
    name: string,
    value: string,
    maxAge: number,
    cookiePath = GATE_URL_PATH
  ): string {
    return stringifySetCookie({
      name,
      value,
      maxAge,
      path: cookiePath,
      httpOnly: true,
      sameSite: "lax",
      secure: this.#publicUrl.protocol === "https:"
    });
  }
}

function readCookie(
  request: FastifyRequest,
  name: string
): string | undefined {
  return parseCookie(request.headers.cookie ?? "")[name];
}
