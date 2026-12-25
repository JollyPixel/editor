// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies

// Import Internal Dependencies
import { historySetup } from "../helpers/history.ts";
import { EDGE_TILE } from "../helpers/peers.ts";
import {
  cutHoles,
  holeTile
} from "../helpers/terrain.ts";

describe("terrain hole history", () => {
  test("a cut undoes to the filled tile, skipped once a peer has cut that tile again", async() => {
    const { history, document, server, send, settle, skipped } = await historySetup();
    function edgeHoles() {
      const chunk = server.state.terrain.chunk(EDGE_TILE.chunk);
      assert.ok(chunk);

      return chunk.holes.tile(EDGE_TILE.x, EDGE_TILE.z);
    }
    history.record("terrain", null, () => document.patch("holes", [{
      tile: EDGE_TILE,
      holes: holeTile(true)
    }]));
    await settle();
    assert.deepEqual(edgeHoles(), holeTile(true));

    assert.equal(history.undo("terrain"), true);
    await settle();
    assert.deepEqual(edgeHoles(), holeTile(false));

    assert.equal(history.redo("terrain"), true);
    await settle();
    const cut = cutHoles(EDGE_TILE.chunk.x, EDGE_TILE.chunk.z, { [EDGE_TILE.index]: false });
    await send("A", cut, { timestamp: Date.now() + 1000 });
    await settle();

    assert.equal(history.undo("terrain"), false);
    assert.deepEqual(skipped, ["peer"]);
  });

  test("undoing a chunk's removal brings back its holes", async() => {
    const { history, document, server, settle } = await historySetup();
    document.patch("holes", [{ tile: EDGE_TILE, holes: holeTile(true) }]);
    await settle();
    history.record("terrain", null, () => document.removeChunk(EDGE_TILE.chunk.x, EDGE_TILE.chunk.z));
    await settle();

    assert.equal(history.undo("terrain"), true);
    await settle();

    const chunk = server.state.terrain.chunk(EDGE_TILE.chunk);
    assert.ok(chunk);
    const { holes } = chunk;
    assert.deepEqual(holes.tile(EDGE_TILE.x, EDGE_TILE.z), holeTile(true));
  });
});
