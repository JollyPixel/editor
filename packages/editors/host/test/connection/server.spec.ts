// Import Node.js Dependencies
import { once } from "node:events";
import http, { type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { serverConnection } from "#src/connection/server.ts";
import { silentLogger } from "../helpers/logs.ts";
import { shellChannel } from "../helpers/shell.ts";

// CONSTANTS
const kUpgradeTimeoutMs = 2_000;

describe("serverConnection", () => {
  test("joins on the socket the shell launched it with", async() => {
    const server = http.createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const upgraded = once(server, "upgrade", {
      signal: AbortSignal.timeout(kUpgradeTimeoutMs)
    });

    const { client } = await serverConnection({
      identity: { title: "Join" },
      shell: shellChannel({
        identity: { username: "alice", peerId: "peer-alice" },
        socket: `http://127.0.0.1:${port}/p/castle/ws-sync`
      }),
      logger: silentLogger()
    });
    try {
      const [request] = await upgraded as [IncomingMessage];

      assert.equal(request.url, "/p/castle/ws-sync");
    }
    finally {
      client.destroy();
      server.closeAllConnections();
      server.close();
    }
  });
});
