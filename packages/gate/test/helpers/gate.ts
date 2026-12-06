// Import Node.js Dependencies
import { once } from "node:events";
import {
  createServer,
  type Server
} from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

// Import Third-party Dependencies
import type { JoinMode } from "@jolly-pixel/accounts";
import {
  INVITATIONS_URL_PATH,
  createdInvitationReplySchema
} from "@jolly-pixel/server";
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
  type OAuthClient,
  type TrustProxy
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
export const INVITED_PROJECT = "/p/invited/";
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
  const owner = studio.browser();
  await owner.client.register(OWNER, "p".repeat(43));
  const relay = await listenRelay(studio.url);
  const providers = await FakeProviders.listen();
  const gate = new GateServer({
    publicUrl: PUBLIC_URL,
    studio: new StudioSignIn({
      studioUrl: relay.url,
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
    footerLinks: options.footerLinks,
    requestsPerMinute: options.requestsPerMinute,
    trustProxy: options.trustProxy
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
    async invite(role, email) {
      const response = await owner.fetch(new URL(`.${INVITATIONS_URL_PATH}`, studio.url), {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({ role, email })
      });

      return createdInvitationReplySchema.parse(await response.json()).token;
    },
    async [Symbol.asyncDispose]() {
      await gate[Symbol.asyncDispose]();
      relay.server.close();
      await providers[Symbol.asyncDispose]();
      await studio[Symbol.asyncDispose]();
    }
  };
}

async function listenRelay(
  studioUrl: URL
): Promise<{ server: Server; url: URL; }> {
  const server = createServer(async(request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(chunk as Buffer);
    }
    const incoming = new URL(request.url ?? "/", "http://relay.invalid");
    if (
      incoming.pathname.startsWith("/p/") &&
      !incoming.pathname.startsWith(INVITED_PROJECT)
    ) {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ code: "not-found", message: "no such project" }));

      return;
    }
    const target = new URL(studioUrl);
    target.pathname = incoming.pathname.replace(INVITED_PROJECT, "/");
    target.search = incoming.search;
    const headers = new Headers();
    for (const name of ["authorization", "content-type", "x-forwarded-proto"]) {
      const value = request.headers[name];
      if (typeof value === "string") {
        headers.set(name, value);
      }
    }
    const answer = await fetch(target, {
      method: request.method,
      headers,
      body: chunks.length === 0 ? undefined : Buffer.concat(chunks)
    });
    response.writeHead(answer.status, {
      "content-type": answer.headers.get("content-type") ?? "application/json",
      "set-cookie": answer.headers.getSetCookie()
    });
    response.end(Buffer.from(await answer.arrayBuffer()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  return {
    server,
    url: new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`)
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
