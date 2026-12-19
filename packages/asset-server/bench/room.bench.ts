// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  GRID_PART_IDS,
  IDLE_SNAPSHOT,
  benchBackend,
  benchServer,
  connectPeer,
  gridAssetId,
  gridRoom,
  joinRoom,
  paintCommand,
  subscribeParts,
  type BenchBackend
} from "./_fixtures.ts";

// CONSTANTS
const kMemberCounts = [1, 10, 50];
const kRoomKinds = [
  { label: "", parts: false },
  { label: ", parts", parts: true }
];
const kCommandCount = 64;

const suite = defineSuite("asset-server / asset room command", async(bench) => {
  const fixtures: BenchBackend[] = [];
  const closers: (() => Promise<void>)[] = [];

  for (const { label, parts } of kRoomKinds) {
    const fixture = await benchBackend({
      assets: 100,
      grids: kMemberCounts.length,
      contentBytes: 4_096,
      snapshot: IDLE_SNAPSHOT,
      parts
    });
    fixtures.push(fixture);
    const server = benchServer(fixture.backend);
    closers.push(() => server.close());

    for (const [index, count] of kMemberCounts.entries()) {
      const room = gridRoom(gridAssetId(index));
      const peers = Array.from(
        { length: count },
        (_, peer) => connectPeer(server, `peer-${index}-${peer}`)
      );
      for (const peer of peers) {
        await joinRoom(peer, room);
        if (parts) {
          await subscribeParts(peer, room, GRID_PART_IDS);
        }
      }

      const commands = Array.from(
        { length: kCommandCount },
        (_, step) => JSON.stringify({
          room,
          kind: "message",
          payload: paintCommand(step + 1)
        })
      );
      const [author] = peers;
      let step = 0;
      bench.add(`paint [${count} members${label}]`, async() => {
        await author.connection.receive(commands[step++ % kCommandCount]);
      });
    }
  }

  return async() => {
    for (const close of closers) {
      await close();
    }
    for (const fixture of fixtures) {
      await fixture[Symbol.asyncDispose]();
    }
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
