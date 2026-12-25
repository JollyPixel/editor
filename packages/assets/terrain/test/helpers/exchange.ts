// Import Node.js Dependencies
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";
import type {
  ChunkContents,
  ChunkRect
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { terrainHistoryRegistration } from "#src/network/client.ts";
import { gridPeers } from "./peers.ts";
import { heights } from "./terrain.ts";

// CONSTANTS
const kStrip = 13;

export async function stripPeers(
  t: TestContext
) {
  const peers = await gridPeers(t, { width: kStrip, chunkHeights: heights });
  const peer = await peers.join("A");
  const history = new CommandHistory<"terrain">();
  history.register(terrainHistoryRegistration(peer.document, { scope: "terrain" }));

  async function read(
    rect: ChunkRect
  ): Promise<ChunkContents[]> {
    const coords = rect.coords();
    const collected: ChunkContents[] = [];
    const reading = (async() => {
      for await (const chunk of peer.document.stream.read(coords)) {
        collected.push(chunk);
      }
    })();
    await setImmediate();
    await peers.settle();
    await reading;

    return collected;
  }

  return { ...peers, ...peer, history, read };
}
