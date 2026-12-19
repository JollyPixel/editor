// Import Node.js Dependencies
import { once } from "node:events";
import {
  createServer,
  type IncomingMessage,
  type Server as HttpServer
} from "node:http";
import type { Socket } from "node:net";
import type { Duplex } from "node:stream";
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Server,
  Client,
  connectWebSocket
} from "#src/index.ts";
import { WebsocketTransport } from "#src/transport/websocket/WebsocketTransport.ts";
import { WEBSOCKET_PROTOCOL } from "#src/transport/websocket/constants.ts";
import { RecordingExtension } from "../../helpers/server/RecordingExtension.ts";
import { waitFor } from "../../helpers/waitFor.ts";
import { assertBytesRoundTrip } from "../../helpers/transport/bytesRoundTrip.ts";

describe("WebsocketTransport + Client (integration)", () => {
  let httpServer: HttpServer;
  let port: number;

  before(async() => {
    httpServer = createServer();
    httpServer.listen(0);
    await once(httpServer, "listening");

    const address = httpServer.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected a network address");
    }
    port = address.port;
  });

  after(() => {
    httpServer.close();
  });

  test("a revoked client reconnects and authenticates again", async() => {
    let role = "editor";
    const server = new Server({
      auth: {
        authenticate: () => {
          return {
            subject: "alice",
            role
          };
        }
      }
    });
    const extension = new RecordingExtension("test-ns");
    server.register(extension);
    new WebsocketTransport({ httpServer, server, path: "/ws-revoke" });

    const client = new Client({
      socket: () => connectWebSocket({ url: `ws://127.0.0.1:${port}/ws-revoke` }),
      reconnect: { delays: [0] }
    });
    client.room("test-ns").join();
    await waitFor(() => extension.connected.length === 1);

    role = "viewer";
    server.revoke("alice");

    await waitFor(() => extension.connected.length === 2);
    assert.deepEqual(
      extension.peers.map((peer) => peer.identity.role),
      ["editor", "viewer"]
    );

    client.destroy();
  });

  test("two real clients get peer-joined/peer-left over the wire", async() => {
    const server = new Server();
    const extension = new RecordingExtension("test-ns");
    server.register(extension);

    new WebsocketTransport({ httpServer, server, path: "/ws-sync-peers" });

    const clientA = new Client({
      socket: () => connectWebSocket({ url: `ws://127.0.0.1:${port}/ws-sync-peers` })
    });
    const roomA = clientA.room("test-ns");
    roomA.join();
    const joined: string[] = [];
    roomA.on("peer-joined", (event) => joined.push(event.clientId));

    await waitFor(() => extension.connected.length === 1);

    const clientB = new Client({
      socket: () => connectWebSocket({ url: `ws://127.0.0.1:${port}/ws-sync-peers` })
    });
    clientB.room("test-ns").join();

    await waitFor(() => joined.length === 1);
    assert.deepEqual(joined, [extension.clients[1].id]);

    const left: string[] = [];
    roomA.on("peer-left", (event) => left.push(event.clientId));
    clientB.destroy();

    await waitFor(() => extension.disconnected.length === 1);
    await waitFor(() => left.length === 1);
    assert.deepEqual(left, [extension.clients[1].id]);

    clientA.destroy();
  });

  test("connects an upgrade that another listener hands over", async() => {
    const server = new Server();
    const extension = new RecordingExtension("test-ns");
    server.register(extension);
    using transport = new WebsocketTransport({ server });
    function handOver(
      request: IncomingMessage,
      socket: Duplex,
      head: Buffer
    ): void {
      if (request.url === "/projects/a/ws") {
        transport.handleUpgrade(request, socket, head);
      }
    }
    httpServer.on("upgrade", handOver);

    const client = new Client({
      socket: () => connectWebSocket({ url: `ws://127.0.0.1:${port}/projects/a/ws` })
    });
    client.room("test-ns").join();

    await waitFor(() => extension.connected.length === 1);
    client.destroy();
    httpServer.off("upgrade", handOver);
  });

  test("negotiates permessage-deflate only when compression is enabled", async() => {
    const server = new Server();
    server.register(new RecordingExtension("test-ns"));
    new WebsocketTransport({ httpServer, server, path: "/ws-plain" });
    new WebsocketTransport({ httpServer, server, path: "/ws-deflate", compression: true });

    assert.strictEqual(await negotiatedExtensions(port, "/ws-plain"), "");
    assert.match(await negotiatedExtensions(port, "/ws-deflate"), /^permessage-deflate/);
  });

  test("delivers a compressed room broadcast to every member", async() => {
    const server = new Server();
    const extension = new RecordingExtension("test-ns");
    server.register(extension);
    new WebsocketTransport({
      httpServer,
      server,
      path: "/ws-deflate-rooms",
      compression: { level: 1, threshold: 0 }
    });

    const clients = [0, 1].map(() => new Client({
      socket: () => connectWebSocket({
        url: `ws://127.0.0.1:${port}/ws-deflate-rooms`
      })
    }));
    const received: unknown[] = [];
    for (const client of clients) {
      const room = client.room("test-ns");
      room.on("message", (payload) => received.push(payload));
      room.join();
    }
    await waitFor(() => extension.connected.length === 2);

    const payload = { pixels: "A".repeat(64 * 1024) };
    extension.lastContext.room.broadcast(payload);
    await waitFor(() => received.length === 2);

    assert.deepEqual(received, [payload, payload]);
    for (const client of clients) {
      client.destroy();
    }
  });

  test("compresses a broadcast only from the threshold up", async() => {
    const server = new Server();
    const extension = new RecordingExtension("test-ns");
    server.register(extension);
    new WebsocketTransport({
      httpServer,
      server,
      path: "/ws-threshold",
      compression: { threshold: 1024 }
    });
    const received: unknown[] = [];
    const connection = once(httpServer, "connection");
    const client = new Client({
      socket: () => connectWebSocket({
        url: `ws://127.0.0.1:${port}/ws-threshold`
      })
    });
    const room = client.room("test-ns");
    room.on("message", (payload) => received.push(payload));
    room.join();
    const [socket]: Socket[] = await connection;
    await waitFor(() => extension.connected.length === 1);

    const beforeSmall = socket.bytesWritten;
    extension.lastContext.room.broadcast({ pixels: "A".repeat(512) });
    await waitFor(() => received.length === 1);
    const beforeLarge = socket.bytesWritten;
    extension.lastContext.room.broadcast({ pixels: "A".repeat(64 * 1024) });
    await waitFor(() => received.length === 2);

    assert.ok(beforeLarge - beforeSmall > 512);
    assert.ok(socket.bytesWritten - beforeLarge < 1024);
    client.destroy();
  });

  test("carries bytes as binary frames in both directions", async() => {
    const server = new Server();
    const extension = new RecordingExtension("test-ns");
    server.register(extension);
    new WebsocketTransport({
      httpServer,
      server,
      path: "/ws-bytes",
      compression: { threshold: 0 }
    });
    const client = new Client({
      socket: () => connectWebSocket({
        url: `ws://127.0.0.1:${port}/ws-bytes`
      })
    });

    await assertBytesRoundTrip(client, extension, 100_000);
    client.destroy();
  });

  test("terminates its open sockets once disposed", async() => {
    const transport = new WebsocketTransport({
      httpServer,
      server: new Server(),
      path: "/ws-dispose"
    });
    const socket = new WebSocket(
      `ws://127.0.0.1:${port}/ws-dispose`,
      WEBSOCKET_PROTOCOL
    );
    await once(socket, "open");
    const closed = Promise.withResolvers<CloseEvent>();
    socket.addEventListener("close", closed.resolve);

    transport[Symbol.dispose]();

    assert.strictEqual((await closed.promise).code, 1006);
  });
});

async function negotiatedExtensions(
  port: number,
  path: string
): Promise<string> {
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}${path}`,
    WEBSOCKET_PROTOCOL
  );
  const opened = Promise.withResolvers<Event>();
  socket.addEventListener("open", opened.resolve);
  socket.addEventListener("error", opened.reject);
  await opened.promise;
  const { extensions } = socket;
  socket.close();

  return extensions;
}
