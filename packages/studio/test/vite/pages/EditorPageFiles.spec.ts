// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync } from "node:zlib";

// Import Third-party Dependencies
import { EditorPackages } from "@jolly-pixel/server/node";
import {
  BUNDLE,
  HASHED_BUNDLE,
  INDEX_HTML,
  listen,
  PASSED_ON_STATUS,
  voxelMapEditor,
  type PagesServer
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { EditorPageFiles } from "../../../vite/pages/EditorPageFiles.ts";
import {
  builtEditor,
  voxelMapPages
} from "../../helpers/editorPages.ts";

// CONSTANTS
const kImmutable = "public, max-age=31536000, immutable";

describe("EditorPageFiles", () => {
  let editor: Awaited<ReturnType<typeof builtEditor>>;
  let server: PagesServer;

  before(async() => {
    editor = await builtEditor();
    server = await listen(voxelMapPages(editor.dist).middleware);
  });

  after(async() => {
    await server[Symbol.asyncDispose]();
    await editor[Symbol.asyncDispose]();
  });

  test("serves a page and its files, caching only the hashed ones for good", async() => {
    for (const [pathname, type, cacheControl, body] of [
      ["?target=map-1", "text/html; charset=utf-8", "no-cache", INDEX_HTML],
      ["main.css", "text/css; charset=utf-8", "no-cache", ""],
      ["assets/index.js", "text/javascript; charset=utf-8", "no-cache", BUNDLE],
      [HASHED_BUNDLE, "text/javascript; charset=utf-8", kImmutable, BUNDLE]
    ]) {
      const response = await server.fetch(`/editors/voxel-map/${pathname}`);

      assert.equal(response.status, 200, pathname);
      assert.equal(response.headers.get("content-type"), type);
      assert.equal(response.headers.get("cache-control"), cacheControl, pathname);
      assert.equal(await response.text(), body);
    }
  });

  test("redirects a bare editor path to its directory", async() => {
    const response = await server.fetch("/editors/voxel-map?target=map-1");

    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/editors/voxel-map/?target=map-1");
  });

  test("sends the brotli build of a bundle to a client that accepts it", async() => {
    await fs.writeFile(
      path.join(editor.dist, `${HASHED_BUNDLE}.br`),
      brotliCompressSync(BUNDLE)
    );

    const response = await server.fetch(`/editors/voxel-map/${HASHED_BUNDLE}`, {
      headers: {
        "accept-encoding": "br"
      }
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-encoding"), "br");
    assert.equal(response.headers.get("cache-control"), kImmutable);
    assert.equal(await response.text(), BUNDLE);
  });

  test("never serves a missing file or one outside the dist folder, and passes other routes on", async() => {
    for (const [method, pathname, status] of [
      ["GET", "/editors/voxel-map/..%2foutside.txt", 403],
      ["GET", "/editors/voxel-map/escape/outside.txt", 404],
      ["GET", "/editors/voxel-map/.env", 404],
      ["GET", "/editors/voxel-map/missing.js", 404],
      ["GET", "/editors/unknown/", 404],
      ["GET", "/editors/unknown", 404],
      ["GET", "/", PASSED_ON_STATUS],
      ["GET", "/editors/", PASSED_ON_STATUS],
      ["GET", "/assets/index.js", PASSED_ON_STATUS],
      ["POST", "/editors/voxel-map/", PASSED_ON_STATUS]
    ] as const) {
      const response = await server.fetch(pathname, { method });

      assert.equal(response.status, status, `${method} ${pathname}`);
      assert.notEqual(await response.text(), "secret", pathname);
    }
  });

  test("requires the built page of a prebuilt editor", () => {
    const dist = path.join(editor.dist, "missing");

    assert.throws(
      () => new EditorPageFiles(new EditorPackages([
        voxelMapEditor(dist, {
          name: "prebuilt",
          page: {
            kind: "prebuilt"
          }
        })
      ])),
      {
        name: "TypeError",
        message: `"@jolly-pixel/editor.prebuilt" has no built page at "${dist}".`
      }
    );
  });
});
