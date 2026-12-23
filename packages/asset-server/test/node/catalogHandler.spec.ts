// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CATALOG_URL_PATH } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { createCatalogHandler } from "#src/node.ts";
import {
  PASSED_ON_STATUS,
  serveHandler
} from "../helpers/httpServer.ts";
import { assetProject } from "../helpers/project.ts";

describe("catalog HTTP handler", () => {
  test("serves the snapshot, revalidated by its etag until the catalog changes", async() => {
    await using project = await assetProject();
    await project.create("a.png", "one");
    const { catalog } = project.backend;
    await using server = await serveHandler(createCatalogHandler({ projection: catalog }));
    const url = `${server.origin}${CATALOG_URL_PATH}`;

    const first = await fetch(`${url}?since=12`);
    assert.strictEqual(first.status, 200);
    assert.strictEqual(first.headers.get("content-type"), "application/json; charset=utf-8");
    assert.strictEqual(first.headers.get("cache-control"), "no-cache");
    assert.deepEqual(await first.json(), catalog.snapshot());

    const headers = { "if-none-match": first.headers.get("etag") ?? "" };
    assert.strictEqual((await fetch(url, { headers })).status, 304);

    await project.create("b.png", "two");
    const changed = await fetch(url, { headers });
    assert.strictEqual(changed.status, 200);
    assert.deepEqual(await changed.json(), catalog.snapshot());
    assert.strictEqual(catalog.size, 2);
  });

  test("passes other paths on and refuses a non-GET method", async() => {
    await using project = await assetProject();
    await using server = await serveHandler(createCatalogHandler({
      projection: project.backend.catalog
    }));

    const refused = await fetch(`${server.origin}${CATALOG_URL_PATH}`, { method: "POST" });

    assert.strictEqual((await fetch(`${server.origin}/index.html`)).status, PASSED_ON_STATUS);
    assert.strictEqual(refused.status, 405);
    assert.strictEqual(refused.headers.get("allow"), "GET, HEAD");
  });
});
