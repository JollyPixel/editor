// Import Node.js Dependencies
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { ServerProbe } from "../../src/load/server/ServerProbe.ts";

// CONSTANTS
const kBodyBytes = 10_000;

describe("ServerProbe", () => {
  it("should count the bytes written since the mark, on closed sockets too", async() => {
    const httpServer = http.createServer((_request, response) => {
      response.setHeader("connection", "close");
      response.end("a".repeat(kBodyBytes));
    });
    const probe = new ServerProbe(httpServer);

    httpServer.listen(0, "127.0.0.1");
    await once(httpServer, "listening");

    const address = httpServer.address();
    assert.ok(address !== null && typeof address === "object");
    const url = `http://127.0.0.1:${address.port}`;

    async function request(): Promise<void> {
      const connection = once(httpServer, "connection");
      const response = await fetch(url);
      await response.text();
      const [socket] = await connection;
      if (!socket.closed) {
        await once(socket, "close");
      }
    }

    await request();
    probe.mark();
    assert.equal(probe.sample().wireBytes, 0);
    await request();

    const { wireBytes } = probe.sample();
    assert.ok(wireBytes >= kBodyBytes);
    assert.ok(wireBytes < kBodyBytes * 2);
    httpServer.close();
  });
});
