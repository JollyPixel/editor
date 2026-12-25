// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";
import {
  ChunkCoord,
  DEFAULT_MATERIAL_TEXTURE_SIZE,
  DEFAULT_TERRAIN_CLIFF,
  GROUND_MATERIAL,
  terrainSnapshot,
  type TerrainReader,
  type TileCoord
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { TerrainCommand } from "#src/index.ts";
import { terrainHistoryRegistration } from "#src/network/client.ts";
import { MAX_PATCH_TILES } from "#src/model/TerrainCommand.schema.ts";
import {
  historySetup,
  peerTile
} from "../helpers/history.ts";
import {
  EDGE_TILE,
  ORIGIN_TILE,
  addWideChunkBlock,
  edgePeerSetup,
  terrainPeers,
  WIDE_BLOCK_CENTRE
} from "../helpers/peers.ts";
import {
  tileHeights
} from "../helpers/terrain.ts";

function edgeHeight(
  { document }: Awaited<ReturnType<typeof edgePeerSetup>>
): number {
  const chunk = document.terrain.chunk(EDGE_TILE.chunk);
  assert.ok(chunk);

  return chunk.tileHeights(EDGE_TILE.x, EDGE_TILE.z)[0];
}

function heightAt(
  terrain: TerrainReader,
  tile: TileCoord
): number | undefined {
  return terrain.chunk(tile.chunk)?.tileHeights(tile.x, tile.z)[0];
}

describe("terrain history", () => {
  test("a stroke of several commits undoes and redoes as one step, on the server too", async() => {
    const peers = await historySetup();
    const { history, settle } = peers;
    await peers.stroke(3, 5);

    assert.equal(history.state("terrain").undoCount, 1);
    assert.equal(history.undo("terrain"), true);
    await settle();
    assert.equal(edgeHeight(peers), 8);

    assert.equal(history.redo("terrain"), true);
    await settle();
    assert.equal(edgeHeight(peers), 5);
  });

  test("undo is skipped once a peer changed one of the stroke's tiles, not another tile", async() => {
    const peers = await historySetup();
    const { history, send, settle, skipped } = peers;
    await peers.stroke(5);
    await send(
      "A",
      { action: "heights-patched", tiles: [peerTile(ORIGIN_TILE, 1)] },
      { timestamp: Date.now() + 1000 }
    );
    await settle();
    assert.equal(history.state("terrain").undoCount, 1);
    assert.deepEqual(skipped, []);

    await send(
      "A",
      { action: "heights-patched", tiles: [peerTile(EDGE_TILE, -2)] },
      { timestamp: Date.now() + 2000 }
    );
    await settle();

    assert.equal(history.undo("terrain"), false);
    assert.deepEqual(skipped, ["peer"]);
    assert.equal(edgeHeight(peers), -2);
  });

  test("undoing a chunk's creation is skipped once a peer sculpted it", async() => {
    const { history, document, send, settle, skipped } = await historySetup();
    history.record("terrain", null, () => document.addChunk(2, 0));
    await settle();
    await send(
      "A",
      { action: "heights-patched", tiles: [{ ...peerTile(EDGE_TILE, 4), x: 2 }] },
      { timestamp: Date.now() + 1000 }
    );
    await settle();

    assert.equal(history.undo("terrain"), false);
    assert.deepEqual(skipped, ["peer"]);
  });

  test("the room refuses an undo of a chunk's creation that raced a peer's sculpt", async() => {
    const { history, document, server, send, settle } = await historySetup();
    history.record("terrain", null, () => document.addChunk(2, 0));
    await settle();
    await send(
      "A",
      { action: "heights-patched", tiles: [{ ...peerTile(EDGE_TILE, 4), x: 2 }] },
      { timestamp: Date.now() + 1000 }
    );

    assert.equal(history.undo("terrain"), true);
    await settle();

    assert.equal(server.state.terrain.has(new ChunkCoord(2, 0)), true);
  });

  test("a removed material comes back with its properties on undo, on the server too", async() => {
    const { history, document, settle } = await historySetup();
    document.updateMaterial(GROUND_MATERIAL.id, { tiling: 8, albedo: { id: "grass", kind: "texture" } });
    await settle();
    const before = document.materials.material(GROUND_MATERIAL.id);
    history.record("terrain", null, () => document.removeMaterial(GROUND_MATERIAL.id));
    await settle();

    assert.equal(history.undo("terrain"), true);
    await settle();

    assert.deepEqual(document.materials.material(GROUND_MATERIAL.id), before);
  });

  test(
    "a material edit undoes only its own fields, and is skipped once a peer changed one of them",
    async() => {
      const { history, document, send, settle, skipped } = await historySetup();
      history.record("terrain", null, () => document.updateMaterial(GROUND_MATERIAL.id, { tiling: 8 }));
      await settle();
      await send("A", { action: "material-updated", id: GROUND_MATERIAL.id, changes: { name: "Grass" } });
      await settle();

      assert.equal(history.undo("terrain"), true);
      await settle();
      assert.deepEqual(
        document.materials.material(GROUND_MATERIAL.id),
        { ...GROUND_MATERIAL, name: "Grass" }
      );

      history.record("terrain", null, () => document.updateMaterial(GROUND_MATERIAL.id, { tiling: 8 }));
      await settle();
      await send("A", { action: "material-updated", id: GROUND_MATERIAL.id, changes: { tiling: 2 } });
      await settle();

      assert.equal(history.undo("terrain"), false);
      assert.deepEqual(skipped, ["peer"]);
    }
  );

  test("a texture size change undoes to the previous size", async() => {
    const { history, document, settle } = await historySetup();
    history.record("terrain", null, () => document.changeTextureSize(2048));
    await settle();

    assert.equal(history.undo("terrain"), true);
    await settle();

    assert.equal(document.materials.textureSize, DEFAULT_MATERIAL_TEXTURE_SIZE);
  });

  test("a cliff change undoes to the previous cliff", async() => {
    const { history, document, server, settle } = await historySetup();
    history.record("terrain", null, () => document.changeCliff({ material: GROUND_MATERIAL.id, angle: 40 }));
    await settle();
    assert.deepEqual(server.state.materials.cliff, { material: GROUND_MATERIAL.id, angle: 40 });

    assert.equal(history.undo("terrain"), true);
    await settle();

    assert.deepEqual(document.materials.cliff, DEFAULT_TERRAIN_CLIFF);
  });

  test(
    "merging a long stroke's inverses keeps the first heights per tile and fits the commit size",
    async() => {
      const { compact } = terrainHistoryRegistration((await edgePeerSetup()).document, { scope: "terrain" });
      const firstHeights = new Uint8Array([3]);
      const tiles = Array.from({ length: MAX_PATCH_TILES + 10 }, (_, index) => {
        return { x: index, z: 0, tile: 0, heights: new Uint8Array([1]) };
      });
      assert.ok(compact);
      const merged = compact([
        { action: "heights-patched", tiles },
        { action: "heights-patched", tiles: [{ x: 3, z: 0, tile: 0, heights: firstHeights }] }
      ]);

      assert.ok(merged.every((command) => command.action === "heights-patched" &&
        command.tiles.length <= MAX_PATCH_TILES));
      const written = merged.flatMap(
        (command: TerrainCommand) => (command.action === "heights-patched" ? command.tiles : [])
      );
      assert.equal(written.length, MAX_PATCH_TILES + 10);
      assert.equal(written.find(({ x }) => x === 3)?.heights, firstHeights);
    }
  );

  test("an undo racing a peer's sculpt is refused whole and corrected without a snapshot", async() => {
    const peers = await historySetup();
    const { history, send, document, settle } = peers;
    let resets = 0;
    document.on("reset", () => resets++);
    const step = history.open("terrain", null);
    document.patch("heights", [EDGE_TILE, ORIGIN_TILE].map((tile) => {
      return { tile, heights: tileHeights(5) };
    }));
    step.commit();
    await settle();

    assert.equal(history.undo("terrain"), true);
    await send("A", { action: "heights-patched", tiles: [peerTile(EDGE_TILE, -2)] });
    await settle();

    assert.equal(edgeHeight(peers), -2);
    assert.equal(heightAt(document.terrain, ORIGIN_TILE), 5);
    assert.equal(resets, 0);
  });

  test(
    "a stroke over one command's tile limit reaches the room in several and undoes as one step",
    async(t) => {
      const { server, join, settle, dispose } = terrainPeers();
      t.after(dispose);
      const tiles = await addWideChunkBlock(server);
      const { document, room } = await join("B", { streamCentre: WIDE_BLOCK_CENTRE });
      const history = new CommandHistory<"terrain">();
      history.register(terrainHistoryRegistration(document, { scope: "terrain" }));

      const step = history.open("terrain", null);
      assert.equal(document.patch("heights", tiles.map((tile) => {
        return { tile, heights: tileHeights(4) };
      })), true);
      step.commit();
      assert.ok(room.sent.every((sent) => sent.action !== "heights-patched" ||
        sent.tiles.length <= MAX_PATCH_TILES));
      await settle();
      assert.ok(tiles.every((tile) => heightAt(server.state.terrain, tile) === 4));

      assert.equal(history.state("terrain").undoCount, 1);
      assert.equal(history.undo("terrain"), true);
      await settle();
      assert.ok(tiles.every((tile) => heightAt(server.state.terrain, tile) === 0));
      assert.deepEqual(terrainSnapshot(document), terrainSnapshot(server.state));
    }
  );
});
