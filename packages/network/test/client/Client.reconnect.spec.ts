// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Client,
  UNAUTHORIZED_CLOSE_CODE
} from "#src/index.ts";
import { captureLogger } from "../helpers/captureLogger.ts";
import {
  createReconnectingClient,
  FakeSocket
} from "../helpers/client/FakeSocket.ts";

// CONSTANTS
const kDropped = {
  code: 1006,
  reason: "gone"
};

function readSent(
  socket: FakeSocket
): unknown[] {
  return socket.sent.map((raw) => JSON.parse(raw));
}

function admit(
  socket: FakeSocket,
  self: string,
  peers: string[] = []
): void {
  socket.receive({
    room: "pixel-draw",
    kind: "sync",
    self,
    rights: {},
    members: [self, ...peers].map((clientId) => {
      return {
        clientId,
        role: "default",
        profile: {},
        presence: {}
      };
    })
  });
}

describe("Client — reconnect", () => {
  test("reopens the socket after each delay, the last one repeating", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger } = captureLogger();
    const { sockets } = createReconnectingClient({
      logger,
      reconnect: { delays: [100, 300] }
    });
    sockets[0].open();

    sockets[0].serverClose(kDropped);
    t.mock.timers.tick(99);
    assert.strictEqual(sockets.length, 1);
    t.mock.timers.tick(1);
    assert.strictEqual(sockets.length, 2);

    sockets[1].serverClose(kDropped);
    t.mock.timers.tick(300);
    sockets[2].serverClose(kDropped);
    t.mock.timers.tick(300);

    assert.strictEqual(sockets.length, 4);
  });

  test("rejoins joined rooms with their resume payload before flushing queued envelopes", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger } = captureLogger();
    const { client, sockets } = createReconnectingClient({ logger });
    sockets[0].open();
    const room = client.room("pixel-draw");
    room.resumeWith(() => {
      return { clientId: "A", version: 3 };
    });
    room.join();

    sockets[0].serverClose(kDropped);
    room.updatePresence({ cursor: 1 });
    t.mock.timers.tick(500);
    sockets[1].open();

    assert.deepEqual(readSent(sockets[1]), [
      {
        room: "pixel-draw",
        kind: "join",
        profile: {},
        presence: { cursor: 1 },
        resume: { clientId: "A", version: 3 }
      },
      {
        room: "pixel-draw",
        kind: "presence",
        patch: { cursor: 1 }
      }
    ]);
  });

  test("suspends joined rooms until the server admits them again", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger } = captureLogger();
    const { client, sockets } = createReconnectingClient({ logger });
    sockets[0].open();
    const room = client.room("pixel-draw");
    room.join();
    admit(sockets[0], "A", ["B"]);
    const events: string[] = [];
    room.on("peer-left", ({ clientId }) => events.push(`left:${clientId}`));
    client.on("disconnected", () => events.push("disconnected"));

    sockets[0].serverClose(kDropped);

    assert.strictEqual(room.clientId, null);
    assert.strictEqual(room.peers.size, 0);
    assert.deepEqual(events, ["left:B", "disconnected"]);

    t.mock.timers.tick(500);
    sockets[1].open();
    admit(sockets[1], "C", ["B"]);

    assert.strictEqual(room.clientId, "C");
    assert.deepEqual([...room.peers.keys()], ["B"]);
  });

  test("retries a socket that never opened, sending its queued join once", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { client, sockets } = createReconnectingClient();
    let disconnected = 0;
    client.on("disconnected", () => disconnected++);
    client.room("pixel-draw").join();

    sockets[0].serverClose(kDropped);
    t.mock.timers.tick(500);
    sockets[1].open();

    assert.strictEqual(disconnected, 0);
    assert.strictEqual(client.ready, true);
    assert.deepEqual(readSent(sockets[1]), [
      { room: "pixel-draw", kind: "join", profile: {}, presence: {} }
    ]);
  });

  test("keeps retrying when the socket factory throws", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger, errors } = captureLogger();
    let calls = 0;
    const sockets: FakeSocket[] = [];
    const client = new Client({
      logger,
      socket: () => {
        calls++;
        if (calls === 2) {
          throw new Error("offline");
        }
        const socket = new FakeSocket();
        sockets.push(socket);

        return socket;
      }
    });
    sockets[0].open();

    sockets[0].serverClose(kDropped);
    t.mock.timers.tick(500);
    t.mock.timers.tick(1_000);
    sockets[1].open();

    assert.strictEqual(calls, 3);
    assert.strictEqual(client.ready, true);
    assert.match(errors[0], /failed to reopen the connection/);
  });

  test("an unauthorized close stops reconnecting and reports its reason", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { client, sockets } = createReconnectingClient();
    sockets[0].open();
    const reasons: string[] = [];
    client.on("unauthorized", (reason) => reasons.push(reason));

    sockets[0].serverClose({ code: UNAUTHORIZED_CLOSE_CODE, reason: "disconnected" });
    t.mock.timers.tick(10_000);

    assert.deepEqual(reasons, ["disconnected"]);
    assert.strictEqual(sockets.length, 1);
  });

  test("reconnect after a refusal rejoins joined rooms with their resume payload", () => {
    const { client, sockets } = createReconnectingClient();
    sockets[0].open();
    const room = client.room("pixel-draw");
    room.resumeWith(() => {
      return { clientId: "A", version: 3 };
    });
    room.join();
    admit(sockets[0], "A");

    sockets[0].serverClose({ code: UNAUTHORIZED_CLOSE_CODE, reason: "unauthorized" });
    room.updatePresence({ cursor: 1 });
    client.reconnect();
    sockets[1].open();

    assert.strictEqual(client.ready, true);
    assert.deepEqual(readSent(sockets[1]), [
      {
        room: "pixel-draw",
        kind: "join",
        profile: {},
        presence: { cursor: 1 },
        resume: { clientId: "A", version: 3 },
        replaces: "A"
      }
    ]);
  });

  test("reconnect after a refusal of the first socket sends the join once", () => {
    const { client, sockets } = createReconnectingClient();
    client.room("pixel-draw").join();

    sockets[0].serverClose({ code: UNAUTHORIZED_CLOSE_CODE, reason: "unauthorized" });
    client.reconnect();
    sockets[1].open();

    assert.deepEqual(readSent(sockets[1]), [
      { room: "pixel-draw", kind: "join", profile: {}, presence: {} }
    ]);
  });

  test("reconnect does nothing unless the server refused the session", () => {
    const { client, sockets } = createReconnectingClient();
    sockets[0].open();

    client.reconnect();
    assert.strictEqual(sockets.length, 1);

    sockets[0].serverClose({ code: UNAUTHORIZED_CLOSE_CODE, reason: "unauthorized" });
    client.destroy();
    client.reconnect();
    assert.strictEqual(sockets.length, 1);
  });

  test("destroy during the gap cancels the next attempt", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger } = captureLogger();
    const { client, sockets } = createReconnectingClient({ logger });
    sockets[0].open();

    sockets[0].serverClose(kDropped);
    client.destroy();
    t.mock.timers.tick(10_000);

    assert.strictEqual(sockets.length, 1);
    assert.strictEqual(client.ready, false);
  });

  test("ignores a replaced socket's late events", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger } = captureLogger();
    const { client, sockets } = createReconnectingClient({ logger });
    sockets[0].open();
    const room = client.room("pixel-draw");
    room.join();

    sockets[0].serverClose(kDropped);
    t.mock.timers.tick(500);
    sockets[1].open();
    admit(sockets[0], "stale");
    sockets[0].serverClose(kDropped);

    assert.strictEqual(room.clientId, null);
    assert.strictEqual(client.ready, true);
    assert.strictEqual(sockets.length, 2);
  });
});
