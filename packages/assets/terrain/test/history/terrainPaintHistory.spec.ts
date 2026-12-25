// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies

// Import Internal Dependencies
import {
  historySetup,
  peerTile
} from "../helpers/history.ts";
import { EDGE_TILE } from "../helpers/peers.ts";
import {
  paint,
  splatTile
} from "../helpers/terrain.ts";

describe("terrain paint history", () => {
  test(
    "a paint step undoes to the previous splat, skipped if a peer painted its tile, not sculpted",
    async() => {
      const { history, document, send, settle, skipped } = await historySetup();
      function edgeSplat() {
        const chunk = document.terrain.chunk(EDGE_TILE.chunk);
        assert.ok(chunk);

        return chunk.splat.tile(EDGE_TILE.x, EDGE_TILE.z);
      }
      history.record("terrain", null, () => document.patch("splat", [{
        tile: EDGE_TILE,
        splat: splatTile(3)
      }]));
      await settle();
      await send(
        "A",
        { action: "heights-patched", tiles: [peerTile(EDGE_TILE, 6)] },
        { timestamp: Date.now() + 1000 }
      );
      await settle();

      assert.equal(history.undo("terrain"), true);
      await settle();
      assert.deepEqual(edgeSplat(), splatTile(0));
      const chunk = document.terrain.chunk(EDGE_TILE.chunk);
      assert.ok(chunk);
      assert.equal(chunk.tileHeights(EDGE_TILE.x, EDGE_TILE.z)[0], 6);

      history.record("terrain", null, () => document.patch("splat", [{
        tile: EDGE_TILE,
        splat: splatTile(3)
      }]));
      await settle();
      await send(
        "A",
        paint(EDGE_TILE.chunk.x, EDGE_TILE.chunk.z, { [EDGE_TILE.index]: 8 }),
        { timestamp: Date.now() + 2000 }
      );
      await settle();

      assert.equal(history.undo("terrain"), false);
      assert.deepEqual(skipped, ["peer"]);
    }
  );

  test("undoing a chunk's removal brings back its paint", async() => {
    const { history, document, server, settle } = await historySetup();
    document.patch("splat", [{ tile: EDGE_TILE, splat: splatTile(5) }]);
    await settle();
    history.record("terrain", null, () => document.removeChunk(EDGE_TILE.chunk.x, EDGE_TILE.chunk.z));
    await settle();

    assert.equal(history.undo("terrain"), true);
    await settle();

    const chunk = server.state.terrain.chunk(EDGE_TILE.chunk);
    assert.ok(chunk);
    const { splat } = chunk;
    assert.deepEqual(splat.tile(EDGE_TILE.x, EDGE_TILE.z), splatTile(5));
  });
});
