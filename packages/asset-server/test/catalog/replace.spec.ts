// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ServerOptions } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  CATALOG_REPLACE,
  CATALOG_ROOM,
  CATALOG_TAG
} from "#src/index.ts";
import { CatalogRejectedError } from "#src/client/index.ts";
import { bytes } from "../helpers/bytes.ts";
import { tallyCounter } from "../helpers/kinds.ts";
import {
  assetProject,
  type AssetProject
} from "../helpers/project.ts";

// CONSTANTS
const kPath = "scores/total.counter";

async function counterCatalog(
  project: AssetProject,
  options?: ServerOptions
) {
  const { assetId } = await project.create(kPath, "1");
  await project.backend.flush();

  return {
    assetId,
    catalog: await project.connect(options)
  };
}

function tallyProject(): Promise<AssetProject> {
  const handler = tallyCounter();

  return assetProject({
    handlers: [{
      ...handler,
      conversions: {
        ...handler.conversions,
        ".split": async(content) => {
          return {
            content,
            companions: [
              {
                id: "half",
                kind: "counter",
                content
              }
            ]
          };
        }
      }
    }]
  });
}

describe("catalog:replace over loopback", () => {
  test("new content keeps the asset's ID and path, and its restore point brings the old back", async() => {
    await using project = await tallyProject();
    const { catalog, assetId } = await counterCatalog(project);

    const report = await catalog.replace(assetId, bytes("7"));

    assert.strictEqual(report.replaced, true);
    assert.strictEqual(await project.read(kPath), "7");
    assert.deepEqual([...catalog.records()].map(({ id, path }) => [id, path]), [[assetId, kPath]]);
    const restorePoint = report.restorePoint?.name ?? "";
    assert.match(restorePoint, /^restore\/\d+$/);

    await catalog.restore(assetId, restorePoint);
    assert.strictEqual(await project.read(kPath), "1");
  });

  test("the asset's kind converts content of another format", async() => {
    await using project = await tallyProject();
    const { catalog, assetId } = await counterCatalog(project);

    await catalog.replace(assetId, bytes("|||"), { from: ".tally" });

    assert.strictEqual(await project.read(kPath), "3");
  });

  test("the same content leaves the asset and its tags alone", async() => {
    await using project = await tallyProject();
    const { catalog, assetId } = await counterCatalog(project);

    assert.deepEqual(await catalog.replace(assetId, bytes("1")), { replaced: false });
    assert.deepEqual(await catalog.tags(assetId), []);
  });

  test("an unknown asset and a conversion that creates companions are rejected", async() => {
    await using project = await tallyProject();
    const { catalog, assetId } = await counterCatalog(project);

    await assert.rejects(catalog.replace("no-such-asset", bytes("2")), /no-such-asset/);
    await assert.rejects(
      catalog.replace(assetId, bytes("2"), { from: ".split" }),
      /creates companion assets/
    );
    assert.strictEqual(await project.read(kPath), "1");
  });

  test("a role without the replace right is refused and keeps the content", async() => {
    await using project = await tallyProject();
    const { catalog, assetId } = await counterCatalog(project, {
      rights: {
        default: {
          [`${CATALOG_ROOM}.${CATALOG_REPLACE}`]: "read",
          "*": "write"
        }
      }
    });

    assert.equal(catalog.can(CATALOG_REPLACE), false);
    assert.equal(catalog.can(CATALOG_TAG), true);
    await assert.rejects(catalog.replace(assetId, bytes("9")), CatalogRejectedError);
    assert.deepEqual(await catalog.tags(assetId), []);
    assert.strictEqual(await project.read(kPath), "1");
  });
});
