// Import Third-party Dependencies
import type { JoinMode } from "@jolly-pixel/accounts";
import type { ServedBackend } from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import {
  GateServer,
  GitHubProvider,
  GoogleProvider,
  IdentityStore,
  PAGE_CONTENT_ELEMENT_ID,
  PageBundle,
  type FooterLink,
  type OAuthClient,
  type PageContent,
  type TrustProxy,
  providerCallbackUrl
} from "../../src/index.ts";
import {
  CLIENT_ID,
  CLIENT_SECRET,
  FakeProviders,
  type GitHubAccount,
  type GoogleAccount
} from "./FakeProviders.ts";
import { serveStudio } from "./studio.ts";

// CONSTANTS
export const PUBLIC_URL = new URL("http://studio.test/");
export const PAGE_BUILD = new URL("../fixtures/page/", import.meta.url);
const kPageContent = new RegExp(
  `<script type="application/json" id="${PAGE_CONTENT_ELEMENT_ID}">(?<data>[^<]*)</script>`,
  "u"
);

export function readPageContent(
  html: string
): PageContent {
  const data = kPageContent.exec(html)?.groups?.data;
  if (data === undefined) {
    throw new Error("The page carries no content");
  }

  return JSON.parse(data);
}

export interface ServedGate extends AsyncDisposable {
  url: URL;
  studio: ServedBackend;
  providers: FakeProviders;
  visitor(): Visitor;
  signIn(
    visitor: Visitor,
    provider: "github" | "google",
    account: GitHubAccount | GoogleAccount,
    next?: string
  ): Promise<Response>;
  me(visitor: Visitor): Promise<Response>;
  trustedSignIn(username: string): Promise<Response>;
  invite(role: string, email?: string): Promise<string>;
}

export interface ServeGateOptions {
  footerLinks?: readonly FooterLink[];
  requestsPerMinute?: number;
  trustProxy?: TrustProxy;
}

export async function serveGate(
  join: JoinMode = "open",
  options: ServeGateOptions = {}
): Promise<ServedGate> {
  const studio = await serveStudio(join);
  const providers = await FakeProviders.listen();
  const gate = new GateServer({
    publicUrl: PUBLIC_URL,
    studio: studio.signIn,
    identities: await IdentityStore.open(),
    pages: await PageBundle.read(PAGE_BUILD),
    providers: [
      new GitHubProvider({
        ...client("github"),
        endpoints: providers.github
      }),
      new GoogleProvider({
        ...client("google"),
        endpoints: providers.google
      })
    ],
    footerLinks: options.footerLinks,
    requestsPerMinute: options.requestsPerMinute,
    trustProxy: options.trustProxy
  });
  const url = await gate.listen(0, "127.0.0.1");

  return {
    url,
    studio: studio.backend,
    providers,
    visitor: () => new Visitor(url),
    async signIn(
      visitor,
      provider,
      account,
      next = "/"
    ) {
      const start = await visitor.get(`/_gate/${provider}/start?next=${encodeURIComponent(next)}`);
      const callback = providers.approve(start.headers.get("location") ?? "", account);

      return visitor.get(callback.pathname + callback.search);
    },
    me: (visitor) => fetch(new URL("me", studio.backend.accountsUrl), {
      headers: {
        cookie: visitor.sessionCookie()
      }
    }),
    trustedSignIn: (username) => studio.trustedSignIn(username),
    invite: (role, email) => studio.invite(role, email),
    async [Symbol.asyncDispose]() {
      await gate[Symbol.asyncDispose]();
      await providers[Symbol.asyncDispose]();
      await studio[Symbol.asyncDispose]();
    }
  };
}

function client(
  id: string
): OAuthClient {
  return {
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    redirectUri: providerCallbackUrl(PUBLIC_URL, id)
  };
}

export class Visitor {
  readonly cookies = new Map<string, string>();

  #url: URL;

  constructor(
    url: URL
  ) {
    this.#url = url;
  }

  get(
    pathname: string
  ): Promise<Response> {
    return this.#send(pathname, {});
  }

  postUsername(
    username: string,
    origin = PUBLIC_URL.origin
  ): Promise<Response> {
    return this.#send("/_gate/username", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({ username }).toString()
    });
  }

  sessionCookie(): string {
    return [...this.cookies]
      .filter(([name]) => name.startsWith("jolly_session_"))
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  async #send(
    pathname: string,
    init: RequestInit
  ): Promise<Response> {
    const response = await fetch(new URL(pathname, this.#url), {
      ...init,
      redirect: "manual",
      headers: {
        ...init.headers,
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ")
      }
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const [name, ...value] = pair.split("=");
      if (/Max-Age=0(;|$)/u.test(cookie)) {
        this.cookies.delete(name);
      }
      else {
        this.cookies.set(name, value.join("="));
      }
    }

    return response;
  }
}
