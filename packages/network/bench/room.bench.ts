// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  EXTENSION_NAME,
  GATED_RIGHTS,
  ROOM_NAME,
  EchoExtension,
  SinkHandle,
  cursorPatch,
  createIdentity,
  silentLogger,
  strokeCommand
} from "./_fixtures.ts";
import { RightsTable } from "../src/index.ts";
import { ServerRoom } from "../src/server/room/ServerRoom.ts";
import { ConnectedClient } from "../src/server/connection/ConnectedClient.ts";

// CONSTANTS
const kMemberCounts = [2, 10, 50];
const kVariants = 20;
const kRightsModes = ["open", "gated"] as const;

type RightsMode = typeof kRightsModes[number];

const suite = defineSuite("network / ServerRoom fan-out", async(bench) => {
  const logger = silentLogger();

  for (const rights of kRightsModes) {
    for (const members of kMemberCounts) {
      const room = await joinedRoom(members, rights, logger);
      const replying = await joinedRoom(members, rights, logger, "sender");
      const command = strokeCommand(kVariants - 1);
      const latecomer = {
        handle: new ConnectedClient(new SinkHandle("latecomer")),
        identity: createIdentity("latecomer"),
        presence: cursorPatch(0)
      };
      let step = 0;

      bench
        .add(`presence [${members} members, ${rights}]`, () => {
          room.updatePresence("peer-0", cursorPatch(step++));
        })
        .add(`command echo [${members} members, ${rights}]`, async() => {
          await room.message("peer-0", command);
        })
        .add(`command reply [${members} members, ${rights}]`, async() => {
          await replying.message("peer-0", command);
        })
        .add(`join then leave [${members} members, ${rights}]`, async() => {
          await room.join(latecomer);
          await room.leave(latecomer.handle.id);
        });
    }
  }
});

export default suite;

async function joinedRoom(
  members: number,
  rights: RightsMode,
  logger: ReturnType<typeof silentLogger>,
  replyTo: "room" | "sender" = "room"
): Promise<ServerRoom> {
  const table = new RightsTable(
    rights === "gated" ? GATED_RIGHTS : undefined
  );
  const room = new ServerRoom(
    ROOM_NAME,
    new EchoExtension({
      variants: kVariants,
      replyTo
    }),
    table.scope(EXTENSION_NAME),
    { logger }
  );

  for (let index = 0; index < members; index++) {
    const clientId = `peer-${index}`;
    await room.join({
      handle: new ConnectedClient(new SinkHandle(clientId)),
      identity: createIdentity(clientId, index % 4 === 3 ? "viewer" : "editor")
    });
  }

  return room;
}

if (import.meta.main) {
  await runSuites([suite]);
}
