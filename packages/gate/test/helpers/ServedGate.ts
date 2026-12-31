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
  browser,
  confirmedFetch,
  listenBackend,
  type Browser,
  type ServedBackend
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import {
  GateServer,
  GitHubProvider,
  GoogleProvider,
  IdentityStore,
  PAGE_CONTENT_ELEMENT_ID,
  PageBundle,
  StudioSignIn,
  providerCallbackUrl,
  type GateServerOptions,
  type PageContent
} from "../../src/index.ts";
import {
  CLIENT,
  FakeWeb,
  type ProviderAccount
} from "./FakeWeb.ts";

// CONSTANTS
export const OWNER = "Alice";
export const PAGE_BUILD = new URL("../fixtures/page/", import.meta.url);
const kSecret = "s".repeat(32);
const kPassword = "correct horse";
const kPageContent = new RegExp(
  `<script type="application/json" id="${PAGE_CONTENT_ELEMENT_ID}">(?<data>[^<]*)</script>`,
  "u"
);

export function readPageContent(
  html: string
): PageContent {
  return JSON.parse(kPageContent.exec(html)?.groups?.data ?? "null");
}

export class ServedGate implements AsyncDisposable {
  static async open(
    join: JoinMode = "open",
    options: Partial<GateServerOptions> = {}
  ): Promise<ServedGate> {
    const project = await Project.open(import.meta.dirname, {
      inMemory: true,
      packages: { searchFolders: [] },
      template: {
        version: 1,
        editors: [],
        kinds: {},
        access: DEFAULT_ACCESS
      }
    });
    const backend = await listenBackend(project, {
      join,
      trustProxy: true,
      trustedSignInSecret: kSecret
    });
    const owner = backend.browser();
    await owner.client.register(OWNER, kPassword);
    const web = await FakeWeb.listen(backend.url);
    const { publicUrl = new URL("http://studio.test/") } = options;
    const identities = await IdentityStore.open();
    const server = new GateServer({
      publicUrl,
      studio: new StudioSignIn({
        studioUrl: web.url,
        secret: kSecret,
        publicUrl
      }),
      identities,
      pages: await PageBundle.read(PAGE_BUILD),
      providers: [
        new GitHubProvider({
          ...CLIENT,
          redirectUri: providerCallbackUrl(publicUrl, "github"),
          endpoints: {
            authorize: new URL("github/authorize", web.url).href,
            token: new URL("github/token", web.url).href,
            api: new URL("github/api/", web.url).href
          }
        }),
        new GoogleProvider({
          ...CLIENT,
          redirectUri: providerCallbackUrl(publicUrl, "google"),
          endpoints: {
            authorize: new URL("google/authorize", web.url).href,
            token: new URL("google/token", web.url).href,
            issuers: [web.url.origin]
          }
        })
      ],
      ...options
    });
    const url = await server.listen(0, "127.0.0.1");

    return new ServedGate({ url, publicUrl, identities, backend, owner, web, server });
  }

  #parts: GateParts;

  private constructor(
    parts: GateParts
  ) {
    this.#parts = parts;
  }

  get identities(): IdentityStore {
    return this.#parts.identities;
  }

  visitor(): Visitor {
    return new Visitor(this.#parts);
  }

  async hasAccount(
    username: string
  ): Promise<boolean> {
    const response = await fetch(new URL("trusted", this.#parts.backend.accountsUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${kSecret}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ username })
    });

    return response.status !== 404;
  }

  async invite(
    role: string,
    email: string
  ): Promise<string> {
    const { backend, owner } = this.#parts;
    const fetch = confirmedFetch(owner, kPassword);
    const response = await fetch(new URL(`.${INVITATIONS_URL_PATH}`, backend.url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role, email })
    });

    return createdInvitationReplySchema.parse(await response.json()).token;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#parts.server[Symbol.asyncDispose]();
    await this.#parts.web[Symbol.asyncDispose]();
    await this.#parts.backend[Symbol.asyncDispose]();
  }
}

interface GateParts {
  url: URL;
  identities: IdentityStore;
  publicUrl: URL;
  backend: ServedBackend;
  owner: Browser;
  web: FakeWeb;
  server: GateServer;
}

export interface Page {
  status: number;
  html: string;
  content: PageContent;
}

export interface Me {
  status: number;
  code?: string;
  account?: {
    username: string;
    role: string;
  };
}

export class Visitor {
  #parts: GateParts;
  #browser: Browser;

  constructor(
    parts: GateParts
  ) {
    this.#parts = parts;
    this.#browser = browser(parts.url);
  }

  get cookies(): ReadonlyMap<string, string> {
    return this.#browser.cookies;
  }

  get(
    pathname: string,
    init: RequestInit = {}
  ): Promise<Response> {
    return this.#browser.fetch(new URL(pathname, this.#parts.url), {
      redirect: "manual",
      ...init
    });
  }

  postUsername(
    username: string,
    origin = this.#parts.publicUrl.origin
  ): Promise<Response> {
    return this.get("/_gate/username", {
      method: "POST",
      headers: { origin },
      body: new URLSearchParams({ username })
    });
  }

  async approve(
    provider: "github" | "google",
    account: ProviderAccount,
    next = "/"
  ): Promise<URL> {
    const start = await this.get(`/_gate/${provider}/start?next=${encodeURIComponent(next)}`);

    return this.#parts.web.approve(start.headers.get("location") ?? "", account);
  }

  async signIn(
    provider: "github" | "google",
    account: ProviderAccount,
    next?: string
  ): Promise<Page> {
    const { pathname, search } = await this.approve(provider, account, next);

    return readPage(await this.get(pathname + search));
  }

  async me(): Promise<Me> {
    const response = await this.#browser.fetch(new URL("me", this.#parts.backend.accountsUrl));

    return {
      ...await response.json(),
      status: response.status
    };
  }
}

export async function readPage(
  response: Response
): Promise<Page> {
  const html = await response.text();

  return {
    status: response.status,
    html,
    content: readPageContent(html)
  };
}
