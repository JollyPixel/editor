// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CATALOG_IMPORT,
  CATALOG_ROOM,
  exportAssetArchive
} from "#src/index.ts";
import { CatalogRejectedError } from "#src/client/index.ts";
import { assetProject } from "../helpers/project.ts";

async function singleLinkArchive(): Promise<Uint8Array> {
  await using project = await assetProject();
  await project.link("map.link");

  return (await exportAssetArchive(project.backend)).unwrap();
}

describe("catalog archive commands over loopback", () => {
  test("export, plan and import round trip between two projects", async() => {
    await using origin = await assetProject();
    const texture = await origin.link("texture.link");
    const map = await origin.link("map.link", texture);
    await origin.link("unrelated.link");
    const archive = await (await origin.connect()).exportArchive(map);

    await using target = await assetProject();
    const importer = await target.connect();

    const plan = await importer.planImport(archive);
    assert.deepEqual(plan.live, []);
    assert.deepEqual(plan.fresh.map(({ id }) => id), [texture, map]);

    const report = await importer.importArchive(archive, { onConflict: "keep" });
    assert.deepEqual(report.root, { id: map, kind: "link" });
    assert.deepEqual(report.created.map(({ id }) => id), [texture, map]);
    assert.strictEqual(importer.record(map)?.path, "map.link");
    assert.strictEqual(await target.read("map.link"), texture);

    const again = await importer.planImport(archive);
    assert.deepEqual(again.live.map(({ id }) => id), [texture, map]);
  });

  test("rejects an archive over the content cap, both ways", async() => {
    const archive = await singleLinkArchive();
    await using capped = await assetProject({
      catalog: {
        maxContentBytes: 64
      }
    });
    const map = await capped.link("map.link");
    const catalog = await capped.connect();

    await assert.rejects(catalog.exportArchive(map), CatalogRejectedError);
    await assert.rejects(
      catalog.importArchive(archive, { onConflict: "keep" }),
      CatalogRejectedError
    );
    assert.strictEqual(capped.backend.catalog.size, 1);
  });

  test("applies the configured archive limits and rejects a corrupt archive", async() => {
    const archive = await singleLinkArchive();
    await using capped = await assetProject({
      catalog: {
        archiveLimits: {
          maxEntryBytes: 4
        }
      }
    });
    const catalog = await capped.connect();

    await assert.rejects(catalog.planImport(archive), /exceeds 4 bytes/);
    await assert.rejects(
      catalog.importArchive(archive, { onConflict: "keep" }),
      /exceeds 4 bytes/
    );
    await assert.rejects(
      catalog.planImport(new Uint8Array([1, 2, 3])),
      /not a readable ZIP/
    );
    assert.strictEqual(capped.backend.catalog.size, 0);
  });

  test("a role without the import right plans but writes nothing", async() => {
    const archive = await singleLinkArchive();
    await using target = await assetProject();
    const catalog = await target.connect({
      rights: {
        default: {
          [`${CATALOG_ROOM}.${CATALOG_IMPORT}`]: "read",
          "*": "write"
        }
      }
    });

    assert.strictEqual((await catalog.planImport(archive)).fresh.length, 1);
    await assert.rejects(
      catalog.importArchive(archive, { onConflict: "keep" }),
      CatalogRejectedError
    );
    assert.strictEqual(target.backend.catalog.size, 0);
  });
});
