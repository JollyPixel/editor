// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_VIEW_ROOM,
  CatalogClient
} from "@jolly-pixel/asset-server/client";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";
import { connectWebSocket } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  AUDIT_URL_PATH,
  auditPageSchema
} from "#src/audit/api.ts";
import { GOLEM_TOKENS_URL_PATH } from "#src/golem/api.ts";
import {
  SHARES_URL_PATH,
  createdShareReplySchema
} from "#src/shares/api.ts";
import {
  requestUpgrade,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";
import { StudioClients } from "../../helpers/StudioClients.ts";

// CONSTANTS
const kTimeoutMs = 5_000;
const kReaderMessageBytes = 4 * 1024 * 1024;

describe("ServerBackend", () => {
  test("a share link's guest reads only the closure of its asset", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const created = await sendJson(
      await backend.signedIn(),
      new URL(SHARES_URL_PATH, backend.url),
      { assetId: "map-overworld", lifetime: "1d" }
    );
    const { link } = createdShareReplySchema.parse(await created.json());

    const catalog = await CatalogClient.connect(clients.holder(link.token), {
      room: CATALOG_VIEW_ROOM,
      timeoutMs: kTimeoutMs
    });

    assert.deepEqual(
      [...catalog.records()].map((record) => record.id).sort(),
      ["blockset-overworld", "map-overworld"]
    );
  });

  test("closes a guest that sends a message larger than a reader needs", async() => {
    await using backend = await serveBackend();
    const created = await sendJson(
      await backend.signedIn(),
      new URL(SHARES_URL_PATH, backend.url),
      { assetId: "map-overworld", lifetime: "1d" }
    );
    const { link } = createdShareReplySchema.parse(await created.json());
    const { promise, resolve } = Promise.withResolvers<number | undefined>();
    const socket = connectWebSocket({
      url: backend.socketUrl,
      credential: link.token
    });
    socket.addEventListener("open", () => socket.send("x".repeat(kReaderMessageBytes + 1)));
    socket.addEventListener("close", ({ code }) => resolve(code));

    assert.equal(await promise, 1009);
  });

  test("an agent token edits as its owner's golem until it is revoked", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const bob = await backend.signedIn("Bob");
    const { token, value } = await clients.token(bob, "Builder");
    const agent = clients.holder(value);

    const catalog = await CatalogClient.connect(agent, { timeoutMs: kTimeoutMs });
    await catalog.rename("map-overworld", "maps/renamed.voxelmap");

    const audit = await alice.fetch(new URL(`${AUDIT_URL_PATH}?category=structure`, backend.url));
    assert.deepEqual(auditPageSchema.parse(await audit.json()).rows[0].actor, {
      key: `user:agent:${token.id}`,
      id: `agent:${token.id}`,
      name: "Builder (Bob)",
      kind: "agent"
    });

    const refused = Promise.withResolvers<void>();
    agent.on("unauthorized", () => refused.resolve());
    await bob.fetch(new URL(GOLEM_TOKENS_URL_PATH + token.id, backend.url), { method: "DELETE" });
    await refused.promise;
  });

  test("compresses its sockets with permessage-deflate only when asked", async() => {
    for (const [compression, extensions] of [
      [undefined, /^$/],
      [true, /^permessage-deflate/]
    ] as const) {
      await using backend = await serveBackend({ compression });
      const response = await requestUpgrade(new URL(DEFAULT_WEBSOCKET_PATH, backend.url));
      response.socket.destroy();

      assert.equal(response.statusCode, 101);
      assert.match(response.headers["sec-websocket-extensions"] ?? "", extensions);
    }
  });

  test("refuses an upgrade from another browser origin and accepts its own or none", async() => {
    await using backend = await serveBackend();

    for (const [headers, upgraded] of [
      [{ origin: "http://evil.example" }, false],
      [{ origin: backend.url.origin }, true],
      [{}, true]
    ] as const) {
      const response = await requestUpgrade(new URL(DEFAULT_WEBSOCKET_PATH, backend.url), headers);
      response.socket.destroy();

      assert.equal(response.statusCode === 101, upgraded, JSON.stringify(headers));
    }
  });
});
