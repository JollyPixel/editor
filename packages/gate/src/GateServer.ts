// Import Node.js Dependencies
import type { AddressInfo } from "node:net";

// Import Third-party Dependencies
import {
  InvalidUsernameError,
  Username
} from "@jolly-pixel/accounts";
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
import type { TrustedSignInBody } from "@jolly-pixel/server";

// Import Internal Dependencies
import type {
  ExternalIdentity,
  LinkedAccount
} from "./identity/ExternalIdentity.ts";
import type { IdentityStore } from "./identity/IdentityStore.ts";
import { suggestUsername } from "./identity/suggestUsername.ts";
import { ProviderError } from "./providers/errors/ProviderError.ts";
import {
  createAuthorizationRequest,
  type AuthorizationRequest,
  type OAuthProvider
} from "./providers/OAuthProvider.ts";
import {
  GATE_URL_PATH,
  landingPage,
  messagePage,
  relayPage,
  renderPage,
  usernamePage,
  type FooterLink,
  type PageContent
} from "./pages/pages.ts";
import {
  parseNextPath,
  projectTarget,
  type ProjectTarget
} from "./signin/nextPath.ts";
import { SignInFlows } from "./signin/SignInFlows.ts";
import { StudioSignInError } from "./signin/errors/StudioSignInError.ts";
import type {
  StudioSignIn,
  StudioSignInResult
} from "./signin/StudioSignIn.ts";

// CONSTANTS
export const GATE_PASS_COOKIE = "jolly_gate";
const kFlowCookie = "jolly_gate_flow";
const kChoiceCookie = "jolly_gate_choice";
const kDefaultFlowTimeoutMs = 10 * 60_000;
const kPassMaxAgeSeconds = 15 * 60;
const kFormBodyLimit = 4096;
const kDefaultRequestsPerMinute = 60;
const kTooManyRequests = 429;
const kContentSecurityPolicy = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'"
].join("; ");

interface Flow {
  provider: string;
  request: AuthorizationRequest;
  nextPath: string;
}

interface Choice {
  identity: ExternalIdentity;
  providerLabel: string;
  nextPath: string;
}

interface ProviderRoute {
  Params: {
    provider: string;
  };
  Querystring: Record<string, string | undefined>;
}

interface NextRoute {
  Querystring: {
    next?: string;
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
  #secure: boolean;
  #studio: StudioSignIn;
  #identities: IdentityStore;
  #providers: Map<string, OAuthProvider>;
  #flows: SignInFlows<Flow>;
  #footerLinks: FooterLink[];
  #choices: SignInFlows<Choice>;

  constructor(
    options: GateServerOptions
  ) {
    const timeout = options.flowTimeout ?? kDefaultFlowTimeoutMs;
    this.#publicUrl = new URL(options.publicUrl.origin);
    this.#secure = this.#publicUrl.protocol === "https:";
    this.#studio = options.studio;
    this.#identities = options.identities;
    this.#providers = new Map(
      [...options.providers].map((provider) => [provider.id, provider])
    );
    this.#flows = new SignInFlows({ timeout });
    this.#footerLinks = (options.footerLinks ?? []).map((link) => {
      return { ...link };
    });
    this.#choices = new SignInFlows({ timeout });
    const app = Fastify({
      trustProxy: options.trustProxy ?? false
    });
    app.setErrorHandler((error: FastifyError, _request, reply) => {
      if (error.statusCode !== kTooManyRequests) {
        throw error;
      }

      return this.#page(reply, kTooManyRequests, messagePage(
        "Too many requests",
        "Wait a minute, then try again."
      ));
    });
    void app.register(rateLimit, { global: false });
    this.app = app;
    this.app.after(() => this.#routes(
      timeout,
      options.requestsPerMinute ?? kDefaultRequestsPerMinute
    ));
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

  #routes(
    timeout: number,
    requestsPerMinute: number
  ): void {
    const flowMaxAge = Math.floor(timeout / 1000);
    const limited = {
      config: {
        rateLimit: {
          max: requestsPerMinute,
          timeWindow: 60_000
        }
      }
    };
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

    this.app.get<NextRoute>(GATE_URL_PATH, limited, async(request, reply) => this.#page(
      reply,
      200,
      landingPage([...this.#providers.values()], parseNextPath(request.query.next))
    ));

    this.app.get<NextRoute>(`${GATE_URL_PATH}local`, limited, async(request, reply) => reply
      .header("set-cookie", this.#cookie(GATE_PASS_COOKIE, "local", kPassMaxAgeSeconds, "/"))
      .header("cache-control", "no-store")
      .redirect(parseNextPath(request.query.next), 303));

    this.app.get<ProviderRoute>(`${GATE_URL_PATH}:provider/start`, limited, async(request, reply) => {
      const provider = this.#providers.get(request.params.provider);
      const nextPath = parseNextPath(request.query.next);
      if (provider === undefined) {
        return this.#page(reply, 404, messagePage(
          "Unknown sign-in",
          "This studio does not offer that way to sign in.",
          nextPath
        ));
      }
      const authorization = createAuthorizationRequest();
      const flowId = this.#flows.open({
        provider: provider.id,
        request: authorization,
        nextPath
      });

      return reply
        .header("set-cookie", this.#cookie(kFlowCookie, flowId, flowMaxAge))
        .header("cache-control", "no-store")
        .redirect(provider.authorizationUrl(authorization).href, 303);
    });

    this.app.get<ProviderRoute>(
      `${GATE_URL_PATH}:provider/callback`,
      limited,
      async(request, reply) => this.#callback(request, reply, flowMaxAge)
    );

    this.app.post<UsernameRoute>(
      `${GATE_URL_PATH}username`,
      limited,
      async(request, reply) => this.#chooseUsername(request, reply)
    );
  }

  async #callback(
    request: FastifyRequest<ProviderRoute>,
    reply: FastifyReply,
    flowMaxAge: number
  ): Promise<FastifyReply> {
    const flow = this.#flows.take(readCookie(request, kFlowCookie));
    reply.header("set-cookie", this.#cookie(kFlowCookie, "", 0));
    const provider = this.#providers.get(request.params.provider);
    const { code, state } = request.query;
    if (
      flow === null ||
      provider === undefined ||
      flow.provider !== provider.id ||
      typeof state !== "string" ||
      state !== flow.request.state
    ) {
      return this.#page(reply, 400, messagePage(
        "Sign-in expired",
        "This sign-in is no longer valid. Start again from the sign-in page."
      ));
    }
    if (typeof code !== "string" || code === "") {
      return this.#page(reply, 400, messagePage(
        "Sign-in cancelled",
        `${provider.label} did not confirm who you are.`,
        flow.nextPath
      ));
    }

    let identity: ExternalIdentity;
    try {
      identity = await provider.identify(code, flow.request);
    }
    catch (error) {
      if (error instanceof ProviderError) {
        return this.#page(reply, 502, messagePage(
          "Sign-in failed",
          `${provider.label} did not confirm who you are. Try again in a moment.`,
          flow.nextPath
        ));
      }
      throw error;
    }

    const account = this.#identities.find(identity) ??
      this.#identities.findByEmail(identity.verifiedEmails);
    if (account !== null) {
      const signedIn = await this.#signInLinked(reply, identity, account, flow.nextPath);
      if (signedIn !== null) {
        return signedIn;
      }
    }

    const choiceId = this.#choices.open({
      identity,
      providerLabel: provider.label,
      nextPath: flow.nextPath
    });
    reply.header("set-cookie", this.#cookie(kChoiceCookie, choiceId, flowMaxAge));

    return this.#page(reply, 200, usernamePage({
      provider: provider.label,
      username: suggestUsername(identity.suggestedUsername)
    }));
  }

  async #signInLinked(
    reply: FastifyReply,
    identity: ExternalIdentity,
    account: LinkedAccount,
    nextPath: string
  ): Promise<FastifyReply | null> {
    const body = {
      username: account.username
    };
    const signedIn = await this.#signIn(body, null);
    if (signedIn.ok ? signedIn.reply.account.id !== account.id : signedIn.status === 404) {
      this.#identities.forget(account.id);

      return null;
    }
    if (!signedIn.ok) {
      return this.#refusal(reply, signedIn, nextPath);
    }
    this.#identities.link(identity, account);
    const project = projectTarget(nextPath);
    const joined = project === null ?
      signedIn :
      await this.#signIn(body, project, identity.verifiedEmails);

    return this.#page(
      reply.header("set-cookie", joined.ok ? joined.cookie : signedIn.cookie),
      200,
      relayPage(nextPath)
    );
  }

  async #chooseUsername(
    request: FastifyRequest<UsernameRoute>,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    if (request.headers.origin !== this.#publicUrl.origin) {
      return this.#page(reply, 403, messagePage(
        "Sign-in refused",
        "This form was sent from another site."
      ));
    }
    const choiceId = readCookie(request, kChoiceCookie);
    const choice = this.#choices.peek(choiceId);
    if (choice === null) {
      return this.#page(reply, 400, messagePage(
        "Sign-in expired",
        "This sign-in is no longer valid. Start again from the sign-in page."
      ));
    }
    const typed = request.body?.username ?? "";
    let username: string;
    try {
      username = Username.parse(typed).value;
    }
    catch (error) {
      if (error instanceof InvalidUsernameError) {
        return this.#page(reply, 400, usernamePage({
          provider: choice.providerLabel,
          username: typed,
          error: `Choose another username: ${error.message}.`
        }));
      }
      throw error;
    }

    const body = {
      username,
      create: true
    };
    const result = await this.#signIn(
      body,
      projectTarget(choice.nextPath),
      choice.identity.verifiedEmails
    );
    if (result.ok) {
      this.#choices.take(choiceId);
      this.#identities.link(choice.identity, {
        id: result.reply.account.id,
        username: result.reply.account.username
      });

      return reply
        .header("set-cookie", [this.#cookie(kChoiceCookie, "", 0), result.cookie])
        .header("cache-control", "no-store")
        .redirect(choice.nextPath, 303);
    }
    if (result.code === "username-taken") {
      return this.#page(reply, 409, usernamePage({
        provider: choice.providerLabel,
        username: typed,
        error: `"${username}" is taken. Choose another username.`
      }));
    }
    this.#choices.take(choiceId);
    reply.header("set-cookie", this.#cookie(kChoiceCookie, "", 0));

    return this.#refusal(reply, result, choice.nextPath);
  }

  async #signIn(
    body: TrustedSignInBody,
    project: ProjectTarget | null,
    verifiedEmails: readonly string[] = []
  ): Promise<StudioSignInResult> {
    try {
      return await this.#studio.signIn(body, project, verifiedEmails);
    }
    catch (error) {
      if (error instanceof StudioSignInError) {
        return {
          ok: false,
          status: 502,
          code: "studio-unreachable"
        };
      }
      throw error;
    }
  }

  #refusal(
    reply: FastifyReply,
    result: Extract<StudioSignInResult, { ok: false; }>,
    nextPath: string
  ): FastifyReply {
    switch (result.code) {
      case "invitation-required":
        return this.#page(reply, 403, messagePage(
          "Invitation required",
          "This project accepts new people by invitation only. Ask one of its admins for an invitation."
        ));
      case "invitation-not-found":
        return this.#page(reply, 404, messagePage(
          "Invitation unavailable",
          "This invitation has expired, was already used or was revoked. " +
          "Ask the project's admins for a new one."
        ));
      case "invitation-refused":
        return this.#page(reply, 403, messagePage(
          "Invitation refused",
          "This invitation is for another email address. " +
          "Sign in with the GitHub or Google account it was sent to."
        ));
      case "not-found":
        return this.#page(reply, 404, messagePage(
          "Project not found",
          "This project does not exist, or its address changed. Check the link you were given."
        ));
      case "refused":
        return this.#page(reply, 403, messagePage(
          "Sign-in refused",
          "This account cannot sign in this way. Use its JollyPixel password.",
          nextPath
        ));
      default:
        return this.#page(reply, 502, messagePage(
          "Sign-in failed",
          "The studio could not sign you in. Try again in a moment.",
          nextPath
        ));
    }
  }

  #page(
    reply: FastifyReply,
    status: number,
    page: PageContent
  ): FastifyReply {
    return reply
      .code(status)
      .header("content-type", "text/html; charset=utf-8")
      .header("content-security-policy", kContentSecurityPolicy)
      .header("referrer-policy", "same-origin")
      .header("cache-control", "no-store")
      .send(renderPage(page, this.#footerLinks).value);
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
      secure: this.#secure
    });
  }
}

function readCookie(
  request: FastifyRequest,
  name: string
): string | undefined {
  return parseCookie(request.headers.cookie ?? "")[name];
}
