// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { terrainSnapshot } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  historySetup,
  peerTile
} from "../helpers/history.ts";
import { EDGE_TILE } from "../helpers/peers.ts";
import {
  networkCommand,
  paint,
  splatTile
} from "../helpers/terrain.ts";

describe("terrain paint history", () => {
  test(
    "a paint step undoes to the previous splat, skipped if a peer painted its tile, not sculpted",
    async() => {
      const { history, document, server, route, skipped } = await historySetup();
      function edgeSplat() {
        const chunk = document.terrain.chunk(EDGE_TILE.chunk);
        assert.ok(chunk);

        return chunk.splat.tile(EDGE_TILE.x, EDGE_TILE.z);
      }
      history.record("terrain", null, () => document.patch("splat", [{
        tile: EDGE_TILE,
        splat: splatTile(3)
      }]));
      await route();
      await server.receive("A", networkCommand(
        { action: "heights-patched", tiles: [peerTile(EDGE_TILE, 6)] },
        { clientId: "A", timestamp: Date.now() + 1000 }
      ));
      await route();

      assert.equal(history.undo("terrain"), true);
      await route();
      assert.deepEqual(edgeSplat(), splatTile(0));
      const chunk = document.terrain.chunk(EDGE_TILE.chunk);
      assert.ok(chunk);
      assert.equal(chunk.tileHeights(EDGE_TILE.x, EDGE_TILE.z)[0], 6);
      assert.deepEqual(terrainSnapshot(document), terrainSnapshot(server.state));

      history.record("terrain", null, () => document.patch("splat", [{
        tile: EDGE_TILE,
        splat: splatTile(3)
      }]));
      await route();
      await server.receive("A", networkCommand(
        paint(EDGE_TILE.chunk.x, EDGE_TILE.chunk.z, { [EDGE_TILE.index]: 8 }),
        { clientId: "A", timestamp: Date.now() + 2000 }
      ));
      await route();

      assert.equal(history.undo("terrain"), false);
      assert.deepEqual(skipped, ["peer"]);
    }
  );

  test("undoing a chunk's removal brings back its paint", async() => {
    const { history, document, server, route } = await historySetup();
    document.patch("splat", [{ tile: EDGE_TILE, splat: splatTile(5) }]);
    await route();
    history.record("terrain", null, () => document.removeChunk(EDGE_TILE.chunk.x, EDGE_TILE.chunk.z));
    await route();

    assert.equal(history.undo("terrain"), true);
    await route();

    const chunk = server.state.terrain.chunk(EDGE_TILE.chunk);
    assert.ok(chunk);
    const { splat } = chunk;
    assert.deepEqual(splat.tile(EDGE_TILE.x, EDGE_TILE.z), splatTile(5));
    assert.deepEqual(terrainSnapshot(document), terrainSnapshot(server.state));
  });
});
