// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { GUEST_PARAM } from "@jolly-pixel/accounts";
import {
  Client,
  connectWebSocket,
  type ClientSocket
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  GOLEM_TOKENS_URL_PATH,
  createdAgentTokenReplySchema,
  type CreatedAgentTokenReply
} from "#src/golem/api.ts";
import {
  signedInSocket,
  type Browser,
  type ServedBackend
} from "#src/testing.ts";
import { sendJson } from "./requests.ts";
import type { SignedInBrowser } from "./serverBackend.ts";

export class StudioClients implements Disposable {
  #backend: ServedBackend;
  #clients: Client[] = [];

  constructor(
    backend: ServedBackend
  ) {
    this.#backend = backend;
  }

  async token(
    owner: SignedInBrowser,
    name = "Golem"
  ): Promise<CreatedAgentTokenReply> {
    const url = new URL(GOLEM_TOKENS_URL_PATH, this.#backend.url);
    const response = await sendJson(owner.confirmed, url, { name });
    assert.equal(response.status, 201);

    return createdAgentTokenReplySchema.parse(await response.json());
  }

  person(
    account: Browser
  ): Client {
    return this.#open(() => signedInSocket(this.#backend.socketUrl, account));
  }

  guest(
    visitor: Browser
  ): Client {
    return this.#open(() => signedInSocket(
      `${this.#backend.socketUrl}?${GUEST_PARAM}`,
      visitor
    ));
  }

  holder(
    credential: string
  ): Client {
    return this.#open(() => connectWebSocket({
      url: this.#backend.socketUrl,
      credential
    }));
  }

  [Symbol.dispose](): void {
    for (const client of this.#clients) {
      client.destroy();
    }
  }

  #open(
    socket: () => ClientSocket
  ): Client {
    const client = new Client({
      reconnect: {
        delays: [10]
      },
      socket
    });
    this.#clients.push(client);

    return client;
  }
}
