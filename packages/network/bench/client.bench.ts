// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  ROOM_NAME,
  BenchSocket,
  benchProtocols,
  cursorPatch,
  silentLogger,
  strokeCommand,
  syncEnvelope,
  type BenchCommand,
  type BenchSnapshot
} from "./_fixtures.ts";
import {
  Client,
  CommandSync,
  type NetworkServerMessage
} from "../src/index.ts";
import { MessageParser } from "../src/protocol/message/MessageParser.ts";

// CONSTANTS
const kPeers = 10;
const kVariants = 20;
const kSelf = "self";

const suite = defineSuite("network / Client receive", (bench) => {
  const socket = new BenchSocket();
  const client = new Client({
    socket: () => socket,
    logger: silentLogger(),
    reconnect: false
  });
  const { outbound } = benchProtocols(kVariants);
  const room = client.room<
    BenchCommand,
    NetworkServerMessage<BenchCommand, BenchSnapshot>
  >(ROOM_NAME, {
    parser: MessageParser.fromProtocol(outbound)
  });
  const sync = new CommandSync<BenchCommand, BenchSnapshot>(room, {
    reconciler: {
      keys: () => [],
      narrow: () => null,
      revert: () => true,
      replay: () => true
    }
  });
  let applied = 0;
  sync.on("command", () => {
    applied++;
  });

  socket.open();
  room.join();
  socket.deliver(syncEnvelope(kSelf, kPeers));
  socket.deliver(serverMessage({
    type: "snapshot",
    data: { pixels: "" },
    version: 0
  }));

  let version = 0;
  const peerCommands = Array.from({ length: 64 }, () => serverMessage({
    type: "command",
    data: strokeCommand(kVariants - 1, 1, "peer-1"),
    version: ++version
  }));
  const presence = Array.from({ length: 64 }, (_, step) => JSON.stringify({
    room: ROOM_NAME,
    kind: "peer-presence",
    clientId: "peer-1",
    patch: cursorPatch(step)
  }));
  let step = 0;
  const { action, color, xy } = strokeCommand(kVariants - 1);

  bench
    .add(`peer command [${kVariants} variants]`, () => {
      socket.deliver(peerCommands[step++ % peerCommands.length]);
    })
    .add(`peer presence [${kPeers} peers]`, () => {
      socket.deliver(presence[step++ % presence.length]);
    })
    .add("send then own echo", () => {
      const sent = sync.send({
        action,
        color,
        xy
      });
      socket.deliver(serverMessage({
        type: "command",
        data: sent,
        version: ++version
      }));
    });

  return () => {
    sync.destroy();
    client.destroy();
    if (applied === 0) {
      throw new Error("no command reached the document");
    }
  };
});

export default suite;

function serverMessage(
  payload: NetworkServerMessage<BenchCommand, BenchSnapshot>
): string {
  return JSON.stringify({
    room: ROOM_NAME,
    kind: "message",
    payload
  });
}

if (import.meta.main) {
  await runSuites([suite]);
}
