// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { captureLogger } from "../helpers/captureLogger.ts";
import {
  createReconnectingClient,
  type FakeSocket
} from "../helpers/client/FakeSocket.ts";

// CONSTANTS
const kRoom = "pixel-draw";
const kDropped = {
  code: 1006,
  reason: "gone"
};
const kJoin = {
  room: kRoom,
  kind: "join",
  profile: {},
  presence: {}
};

function admit(
  socket: FakeSocket,
  self: string
): void {
  socket.receive({
    room: kRoom,
    kind: "sync",
    self,
    rights: {},
    members: [{
      clientId: self,
      role: "default",
      profile: {},
      presence: {}
    }]
  });
}

describe("Client — rejoin", () => {
  test("each rejoin names the connection the room was last admitted on", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { logger } = captureLogger();
    const { client, sockets } = createReconnectingClient({ logger });
    sockets[0].open();
    client.room(kRoom).join();
    admit(sockets[0], "A");

    sockets[0].serverClose(kDropped);
    t.mock.timers.tick(500);
    sockets[1].serverClose(kDropped);
    t.mock.timers.tick(1_000);
    sockets[2].open();
    admit(sockets[2], "C");
    sockets[2].serverClose(kDropped);
    t.mock.timers.tick(2_000);
    sockets[3].open();

    assert.deepEqual(
      [sockets[0], sockets[2], sockets[3]].map(
        (socket) => socket.sent.map((raw) => JSON.parse(raw))
      ),
      [
        [kJoin],
        [{ ...kJoin, replaces: "A" }],
        [{ ...kJoin, replaces: "C" }]
      ]
    );
  });
});
