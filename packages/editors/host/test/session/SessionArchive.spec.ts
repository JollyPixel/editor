// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ARCHIVE_MIME_TYPE } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { CatalogSessionArchive } from "#src/session/SessionArchive.ts";
import { ArchiveImportDisabledError } from "#src/session/errors/ArchiveImportDisabledError.ts";
import { SessionConnection } from "#src/session/SessionConnection.ts";
import {
  ASSET_ID,
  StandalonePage
} from "../helpers/standalone.ts";

// CONSTANTS
const kPlan = {
  live: [],
  fresh: [],
  sharedDependents: [],
  incompatible: []
};
const kReport = {
  created: [],
  replaced: [],
  kept: [],
  failed: []
};

function createArchive(
  canImport: boolean
) {
  const calls: unknown[][] = [];

  return {
    calls,
    archive: new CatalogSessionArchive({
      canImport,
      catalog: {
        exportArchive: async(root) => {
          calls.push(["export", root]);

          return new Uint8Array([1, 2, 3]);
        },
        planImport: async(archive) => {
          calls.push(["plan", ...archive]);

          return kPlan;
        },
        importArchive: async(archive, { onConflict }) => {
          calls.push(["import", ...archive, onConflict]);

          return kReport;
        }
      }
    })
  };
}

describe("CatalogSessionArchive", () => {
  test("exports a zip blob, plans and imports the bytes of a file", async() => {
    const { archive, calls } = createArchive(true);
    const file = new Blob([new Uint8Array([9, 8])]);

    const blob = await archive.export("map");
    assert.equal(blob.type, ARCHIVE_MIME_TYPE);
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), new Uint8Array([1, 2, 3]));
    assert.equal(await archive.plan(file), kPlan);
    assert.equal(await archive.import(file, { onConflict: "replace" }), kReport);

    assert.deepEqual(calls, [
      ["export", "map"],
      ["plan", 9, 8],
      ["import", 9, 8, "replace"]
    ]);
  });

  test("refuses to import when the offline data does not persist", async() => {
    const { archive, calls } = createArchive(false);

    await assert.rejects(
      archive.import(new Blob([]), { onConflict: "keep" }),
      ArchiveImportDisabledError
    );
    assert.deepEqual(calls, []);
  });

  test("a memory-backed offline connection exports but cannot import", async(t) => {
    const page = await StandalonePage.open(t);
    const connection = await SessionConnection.connect(page.connect());
    t.after(() => connection.dispose());

    assert.equal(connection.offline?.persistent, false);
    assert.equal(connection.archive.canImport, false);
    const { live } = await connection.archive.plan(await connection.archive.export(ASSET_ID));
    assert.deepEqual(live.map(({ id }) => id), [ASSET_ID]);
  });
});
