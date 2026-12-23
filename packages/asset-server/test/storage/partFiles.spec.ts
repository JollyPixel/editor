// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  CatalogFolders,
  CatalogProjection
} from "#src/index.ts";
import {
  syncHarness,
  type SyncHarness
} from "../helpers/backend.ts";
import {
  tileHandler,
  TILE_CHANGED,
  type TileCommand,
  type TileState
} from "../helpers/kinds.ts";
import { bytes } from "../helpers/bytes.ts";

function tilesHarness(
  files: Record<string, string> = {}
): Promise<SyncHarness> {
  return syncHarness({
    handlers: [tileHandler()],
    source: new MemoryAssetSource(
      Object.entries(files).map(([path, content]) => [path, bytes(content)])
    )
  });
}

async function tilesAsset(
  harness: SyncHarness,
  path = "w.tiles"
): Promise<string> {
  const { assetId } = await harness.create(path);
  await harness.flush();

  return assetId;
}

async function change(
  harness: SyncHarness,
  assetId: string,
  command: TileCommand
): Promise<void> {
  await harness.states.acquire(assetId, "tiles");
  await harness.append(assetId, "tiles", TILE_CHANGED, command);
  await harness.scheduler.snapshot(assetId);
  await harness.flush();
}

async function replayed(
  harness: SyncHarness,
  assetId: string
): Promise<Record<string, string>> {
  harness.states.release(assetId);
  const entry = await harness.states.acquire(assetId, "tiles");

  return Object.fromEntries((entry.state as TileState).tiles);
}

describe("AssetProjector — part files", () => {
  test("follow their asset's edits, moves and deletion", async() => {
    await using harness = await tilesHarness();
    const assetId = await tilesAsset(harness);

    await change(harness, assetId, { action: "paint", tile: "b", value: "sand" });
    await change(harness, assetId, { action: "erase", tile: "a" });
    assert.deepEqual(await harness.files(), {
      "w.tiles": "b",
      "w.tiles.parts/b.tile": "sand"
    });

    await harness.rename(assetId, "maps/w.tiles");
    await harness.flush();
    assert.deepEqual(await harness.files(), {
      "maps/w.tiles": "b",
      "maps/w.tiles.parts/b.tile": "sand"
    });
    assert.deepEqual(await harness.source.folders(), ["maps", "maps/w.tiles.parts"]);

    await harness.remove(assetId);
    await harness.flush();
    assert.deepEqual(await harness.files(), {});
    assert.deepEqual(await harness.source.folders(), ["maps"]);
  });
});

describe("Reconciler — part files", () => {
  test("an edited part updates its asset, a missing one is kept", async() => {
    await using harness = await tilesHarness();
    const { source, reconciler } = harness;
    const assetId = await tilesAsset(harness);
    const part = "w.tiles.parts/a.tile";

    await source.write(part, bytes("lava"));
    const scoped = (await reconciler.reconcile([part])).unwrap();
    await source.write(part, bytes("snow"));
    const full = (await reconciler.reconcile()).unwrap();
    await source.delete(part);
    const missing = (await reconciler.reconcile()).unwrap();

    assert.deepEqual(
      [scoped, full, missing].map(({ updated, created }) => [updated, created]),
      [[1, 0], [1, 0], [0, 0]]
    );
    assert.deepEqual(await replayed(harness, assetId), { a: "snow" });
  });

  test("a part the projector is still writing is left alone", async() => {
    await using harness = await tilesHarness();
    const assetId = await tilesAsset(harness);
    const part = "w.tiles.parts/a.tile";
    const written = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const write = harness.source.write.bind(harness.source);
    harness.source.write = async(path, data) => {
      await write(path, data);
      if (path === part) {
        written.resolve();
        await gate.promise;
      }
    };
    const changed = change(harness, assetId, { action: "paint", tile: "a", value: "lava" });
    await written.promise;

    const report = (await harness.reconciler.reconcile([part])).unwrap();
    gate.resolve();
    await changed;

    assert.strictEqual(report.updated, 0);
  });

  test("a fresh source creates the asset with its parts", async() => {
    await using harness = await tilesHarness({
      "w.tiles": "a,b",
      "w.tiles.parts/a.tile": "grass",
      "w.tiles.parts/b.tile": "sand",
      "w.tiles.parts/notes.txt": "ignored"
    });

    const report = (await harness.reconciler.reconcile()).unwrap();
    const [{ assetId }] = await harness.lifecycle();

    assert.strictEqual(report.created, 1);
    assert.deepEqual(await replayed(harness, assetId), { a: "grass", b: "sand" });
  });

  test("a .parts folder of a kind without parts holds assets", async() => {
    await using harness = await tilesHarness({ "x.png.parts/a.tile": "grass" });

    const report = (await harness.reconciler.reconcile()).unwrap();

    assert.strictEqual(report.created, 1);
  });
});

describe("CatalogFolders — part files", () => {
  test("lists no parts folder of the kinds it is given", async() => {
    await using harness = await tilesHarness();
    await tilesAsset(harness, "maps/w.tiles");
    const cases = [
      { kinds: harness.kinds, expected: ["maps"] },
      { kinds: undefined, expected: ["maps", "maps/w.tiles.parts"] }
    ];
    for (const { kinds, expected } of cases) {
      const folders = new CatalogFolders({
        source: harness.source,
        catalog: new CatalogProjection({ projector: harness.projector }),
        flush: () => harness.flush(),
        kinds
      });

      await folders.refresh();

      assert.deepEqual(folders.toJSON(), expected);
      folders.close();
    }
  });
});
