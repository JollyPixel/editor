// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import type { SceneAsset } from "@jolly-pixel/asset.scene/golem";
import {
  Client,
  type Peer,
  type Room
} from "@jolly-pixel/network/client";
import {
  GOLEM_TOKENS_URL_PATH,
  createdAgentTokenReplySchema,
  AgentChatClient,
  type CreatedAgentTokenReply
} from "@jolly-pixel/server";
import {
  DEFAULT_ACCESS,
  Project
} from "@jolly-pixel/server/node";
import {
  confirmedFetch,
  listenBackend,
  signedInSocket,
  type Browser,
  type ServedBackend
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import type { GolemMcpServerOptions } from "#src/mcp/GolemMcpServer.ts";
import { Golem } from "#src/peer/Golem.ts";
import { McpAgent } from "./McpAgent.ts";

// CONSTANTS
const kPackagesDir = path.join(import.meta.dirname, "..", "..", "..");
const kUntilTimeoutMs = 15_000;
const kPassword = "correct horse";

export const STUDIO_SUITE = { timeout: 30_000 };

export class ServedStudio implements AsyncDisposable {
  static async open(
    defaultRole?: string
  ): Promise<ServedStudio> {
    const project = await Project.open(path.join(import.meta.dirname, "..", "project"), {
      inMemory: true,
      packages: {
        searchFolders: ["assets", "editors"].map((folder) => path.join(kPackagesDir, folder))
      },
      template: {
        version: 1,
        editors: ["@jolly-pixel/editor.scene", "@jolly-pixel/editor.script"],
        kinds: Object.fromEntries(
          ["scene", "script", "voxel-map", "voxel-model", "pixel-art", "environment"]
            .map((kind) => [`@jolly-pixel/asset.${kind}`, {}])
        ),
        access: DEFAULT_ACCESS
      }
    });

    return new ServedStudio(await listenBackend(project, { defaultRole }));
  }

  readonly backend: ServedBackend;

  #accounts = new Map<string, Browser>();
  #opened = new AsyncDisposableStack();

  constructor(
    backend: ServedBackend
  ) {
    this.backend = this.#opened.use(backend);
  }

  get url(): URL {
    return this.backend.url;
  }

  async account(
    username: string
  ): Promise<Browser> {
    let account = this.#accounts.get(username);
    if (account === undefined) {
      account = this.backend.browser();
      this.#accounts.set(username, account);
      await account.client.register(username, kPassword);
    }

    return account;
  }

  async token(
    owner: string,
    name = "Builder"
  ): Promise<CreatedAgentTokenReply> {
    const fetch = confirmedFetch(await this.account(owner), kPassword);
    const response = await fetch(new URL(`.${GOLEM_TOKENS_URL_PATH}`, this.url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name })
    });

    return createdAgentTokenReplySchema.parse(await response.json());
  }

  async revoke(
    owner: string,
    tokenId: string
  ): Promise<void> {
    await this.#tokens(owner, tokenId, { method: "DELETE" });
  }

  async disconnect(
    owner: string,
    tokenId: string
  ): Promise<void> {
    await this.#tokens(owner, `${tokenId}/disconnect`, { method: "POST" });
  }

  async golem(
    owner: string,
    name?: string
  ): Promise<Golem> {
    const { value } = await this.token(owner, name);

    return this.#opened.use(await Golem.connect({ url: this.url, token: value }));
  }

  async mcp(
    owner: string,
    options: GolemMcpServerOptions = {}
  ): Promise<McpAgent> {
    const { value } = await this.token(owner);

    return this.#opened.use(await McpAgent.connect({
      url: this.url,
      token: value,
      ...options
    }));
  }

  async client(
    username: string
  ): Promise<Client> {
    const account = await this.account(username);

    return this.#opened.adopt(new Client({
      reconnect: false,
      socket: () => signedInSocket(this.backend.socketUrl, account)
    }), (client) => client.destroy());
  }

  async chat(
    username: string
  ): Promise<AgentChatClient> {
    const chat = this.#opened.use(AgentChatClient.join(await this.client(username)));
    await chat.ready;

    return chat;
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.#opened.disposeAsync();
  }

  async #tokens(
    owner: string,
    route: string,
    init: RequestInit
  ): Promise<Response> {
    const { fetch } = await this.account(owner);

    return fetch(new URL(`.${GOLEM_TOKENS_URL_PATH}${route}`, this.url), init);
  }
}

export async function until(
  check: () => boolean
): Promise<void> {
  const deadline = performance.now() + kUntilTimeoutMs;
  while (!check()) {
    assert.ok(
      performance.now() < deadline,
      `Still false after ${kUntilTimeoutMs} ms: ${check}`
    );
    await setTimeout(5);
  }
}

export async function openListed(
  golem: Golem,
  sceneId: string
): Promise<SceneAsset> {
  await until(() => golem.catalog.record(sceneId) !== undefined);

  return golem.open(sceneId, "scene");
}

export function peerNamed(
  source: Pick<Room, "peers"> | Iterable<Peer>,
  username: string
): Peer | undefined {
  const peers = "peers" in source ? source.peers.values() : source;

  return Array.from(peers).find(({ profile }) => profile.username === username);
}
