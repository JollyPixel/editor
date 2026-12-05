// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type { JoinMode } from "@jolly-pixel/accounts";
import {
  DEFAULT_ACCESS,
  Project
} from "@jolly-pixel/server/node";
import {
  listenBackend,
  type ServedBackend
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import {
  GateServer,
  GitHubProvider,
  GoogleProvider,
  IdentityStore,
  StudioSignIn,
  type FooterLink,
  type OAuthClient
} from "../../src/index.ts";
import {
  CLIENT_ID,
  CLIENT_SECRET,
  FakeProviders,
  type GitHubAccount,
  type GoogleAccount
} from "./FakeProviders.ts";

// CONSTANTS
export const PUBLIC_URL = new URL("http://studio.test/");
export const OWNER = "Alice";
const kSecret = "s".repeat(32);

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
}

export async function serveGate(
  join: JoinMode = "open",
  footerLinks: readonly FooterLink[] = []
): Promise<ServedGate> {
  const project = await Project.open(
    path.join(import.meta.dirname, "..", "project"),
    {
      inMemory: true,
      packages: {
        searchFolders: []
      },
      template: {
        version: 1,
        editors: [],
        kinds: {},
        access: DEFAULT_ACCESS
      }
    }
  );
  const studio = await listenBackend(project, {
    join,
    trustedSignInSecret: kSecret
  });
  await studio.browser().client.register(OWNER, "p".repeat(43));
  const providers = await FakeProviders.listen();
  const gate = new GateServer({
    publicUrl: PUBLIC_URL,
    studio: new StudioSignIn({
      studioUrl: studio.url,
      secret: kSecret,
      secure: false
    }),
    identities: await IdentityStore.open(),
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
    footerLinks
  });
  const url = await gate.listen(0, "127.0.0.1");

  return {
    url,
    studio,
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
    me: (visitor) => fetch(new URL("me", studio.accountsUrl), {
      headers: {
        cookie: visitor.sessionCookie()
      }
    }),
    trustedSignIn: (username) => fetch(new URL("trusted", studio.accountsUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${kSecret}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ username })
    }),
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
    redirectUri: new URL(`_gate/${id}/callback`, PUBLIC_URL).href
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
