// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createClient,
  withoutSync,
  type RecordingClient
} from "../helpers/server/clientConnection.ts";
import { RecordingExtension } from "../helpers/server/RecordingExtension.ts";
import { ConnectedClient } from "#src/server/connection/ConnectedClient.ts";
import { decodeFrame } from "#src/protocol/frame/Frame.ts";
import {
  REPLACED_CLOSE_CODE,
  REPLACED_CLOSE_REASON
} from "#src/protocol/constants.ts";
import {
  Server,
  type ServerConnection
} from "#src/index.ts";

// CONSTANTS
const kRoom = "pixel-draw";

interface ClosableClient extends RecordingClient {
  closes: [number, string][];
}

function createClosableClient(
  id: string
): ClosableClient {
  const sent: unknown[] = [];
  const closes: [number, string][] = [];

  return {
    client: new ConnectedClient({
      id,
      sendFrame: (frame) => sent.push(decodeFrame(frame).unwrap()),
      close: (code, reason) => closes.push([code, reason])
    }),
    sent,
    closes
  };
}

async function joinAs(
  server: Server,
  recording: RecordingClient,
  subject: string,
  replaces?: string
): Promise<ServerConnection> {
  const connection = server.connect(recording.client, {
    subject,
    role: "default"
  });
  await connection.receive({
    room: kRoom,
    kind: "join",
    ...(replaces === undefined ? {} : { replaces })
  });

  return connection;
}

describe("Server — replaced connections", () => {
  test("a rejoin naming its previous connection removes it before joining", async() => {
    await using server = new Server();
    const extension = new RecordingExtension(kRoom);
    server.register(extension);
    const previous = createClosableClient("A1");
    const observer = createClient("B");
    await joinAs(server, previous, "alice");
    await joinAs(server, observer, "bob");
    observer.sent.length = 0;

    await joinAs(server, createClient("A2"), "alice", "A1");

    assert.deepEqual(previous.closes, [[REPLACED_CLOSE_CODE, REPLACED_CLOSE_REASON]]);
    assert.deepEqual(extension.disconnected, ["A1"]);
    assert.deepEqual(withoutSync(observer.sent), [
      {
        room: kRoom,
        kind: "peer-left",
        clientId: "A1"
      },
      {
        room: kRoom,
        kind: "peer-joined",
        clientId: "A2",
        role: "default",
        profile: {},
        presence: {}
      }
    ]);
  });

  test("a join cannot replace a connection of another subject", async() => {
    await using server = new Server();
    const extension = new RecordingExtension(kRoom);
    server.register(extension);
    const victim = createClosableClient("A1");
    await joinAs(server, victim, "alice");

    await joinAs(server, createClient("M"), "mallory", "A1");

    assert.deepEqual(victim.closes, []);
    assert.deepEqual(extension.disconnected, []);
    assert.deepEqual(extension.connected, ["A1", "M"]);
  });

  test("a join naming its own connection replaces nothing", async() => {
    await using server = new Server();
    const extension = new RecordingExtension(kRoom);
    server.register(extension);
    const own = createClosableClient("A1");

    await joinAs(server, own, "alice", "A1");

    assert.deepEqual(own.closes, []);
    assert.deepEqual(extension.connected, ["A1"]);
  });
});

describe("Server — disconnect with stuck activity", () => {
  test("leaves its rooms after 10 s and refuses the join still waiting", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const admission = Promise.withResolvers<boolean>();
    await using server = new Server({
      admits: (_identity, room) => (room === "map" ? admission.promise : true)
    });
    const map = new RecordingExtension("map");
    server.register(new RecordingExtension(kRoom));
    server.register(map);
    const observer = createClient("B");
    await joinAs(server, observer, "bob");
    const connection = await joinAs(server, createClient("A"), "alice");
    const mapJoin = connection.receive({
      room: "map",
      kind: "join"
    });
    observer.sent.length = 0;

    const closed = connection.close();
    await flush();
    assert.deepEqual(observer.sent, []);

    t.mock.timers.tick(10_000);
    await closed;
    assert.deepEqual(observer.sent, [{
      room: kRoom,
      kind: "peer-left",
      clientId: "A"
    }]);

    admission.resolve(true);
    await mapJoin;
    assert.deepEqual(map.connected, []);
  });
});
