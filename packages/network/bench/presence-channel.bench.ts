// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  PRESENCE_KEY,
  ROOM_NAME,
  BenchSocket,
  cursorPatch,
  silentLogger,
  syncEnvelope
} from "./_fixtures.ts";
import {
  Client,
  PresenceChannel
} from "../src/index.ts";

// CONSTANTS
const kPeers = 10;
const kCursorSchema = z.object({
  x: z.number(),
  y: z.number()
});

const suite = defineSuite("network / PresenceChannel", (bench) => {
  const socket = new BenchSocket();
  const client = new Client({
    socket: () => socket,
    logger: silentLogger(),
    reconnect: false
  });
  const room = client.room(ROOM_NAME);
  const cursors = new PresenceChannel(room, {
    key: PRESENCE_KEY,
    decode: kCursorSchema
  });
  let changes = 0;
  cursors.on("change", () => {
    changes++;
  });
  socket.open();
  room.join();
  socket.deliver(syncEnvelope("self", kPeers));

  const received = Array.from({ length: 64 }, (_, step) => JSON.stringify({
    room: ROOM_NAME,
    kind: "peer-presence",
    clientId: "peer-1",
    patch: cursorPatch(step)
  }));
  let step = 0;

  bench
    .add("receive a peer cursor", () => {
      socket.deliver(received[step++ % received.length]);
    })
    .add("publish a cursor", () => {
      step++;
      cursors.publish({
        x: step,
        y: step
      });
    });

  return () => {
    cursors.destroy();
    client.destroy();
    if (changes === 0) {
      throw new Error("no peer cursor reached the channel");
    }
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
