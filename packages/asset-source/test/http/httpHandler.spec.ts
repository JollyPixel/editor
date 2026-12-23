// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AssetPathEscapeError,
  MemoryAssetSource
} from "#src/index.ts";
import { createAssetStaticHandler } from "#src/node.ts";
import { bytes } from "../helpers/bytes.ts";
import { send } from "../helpers/http.ts";

// CONSTANTS
const kBlockUrl = "/assets/textures/block.png";
const kSource = new MemoryAssetSource([
  ["textures/block.png", bytes("png-bytes")],
  ["textures/.keep", bytes("k")],
  ["my textures/a.png", bytes("x")],
  ["maps/overworld.voxelmap.json", bytes("{}")],
  ["notes.unknown", bytes("raw")],
  ["page.html", bytes("<script></script>")],
  ["code.js", bytes("alert(1)")],
  ["icon.svg", bytes("<svg></svg>")],
  [".jollypixel/state.json", bytes("{}")],
  [".JOLLYPIXEL/state.json", bytes("{}")]
]);
const kHandler = createAssetStaticHandler({ source: kSource });

describe("createAssetStaticHandler", () => {
  test("serves a file with its security and caching headers", async() => {
    const { status, headers, body } = await send(kHandler, kBlockUrl);

    assert.strictEqual(status, 200);
    assert.strictEqual(body, "png-bytes");
    assert.strictEqual(headers["content-type"], "image/png");
    assert.strictEqual(headers["content-length"], "9");
    assert.strictEqual(headers["cache-control"], "no-cache");
    assert.strictEqual(headers["x-content-type-options"], "nosniff");
    assert.strictEqual(
      headers["content-security-policy"],
      "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    );
  });

  test("answers each URL with its status", async() => {
    for (const [status, urls] of [
      [200, [
        `${kBlockUrl}?v=2`,
        `${kBlockUrl}#anchor`,
        "/assets/my%20textures/a.png",
        "/assets/textures/.keep"
      ]],
      [400, [
        "/assets/%zz.png",
        "/assets/textures/block.png%00.txt"
      ]],
      [403, [
        "/assets/../secret.txt",
        "/assets/%2e%2e/secret.txt",
        "/assets/textures/../../secret.txt",
        "/assets//etc/passwd",
        "/assets/%2Fetc%2Fpasswd",
        "/assets/C%3A%2FWindows%2Fwin.ini",
        "/assets/%5C%5Cserver%5Cshare%5Ca.png",
        "/assets/con.png",
        "/assets/textures/block.png::$DATA",
        "/assets/textures/block.png."
      ]],
      [404, [
        "/assets/nope.png",
        "/assets/",
        "/assets/.",
        "/assets/textures",
        "/assets/textures/",
        "/assets/.jollypixel/state.json",
        "/assets/.JOLLYPIXEL/state.json"
      ]]
    ] as const) {
      for (const url of urls) {
        const response = await send(kHandler, url);

        assert.strictEqual(response.status, status, url);
        assert.strictEqual(response.nexted, false, url);
      }
    }
  });

  test("passes a request outside the prefix to next()", async() => {
    const handler = createAssetStaticHandler({ source: kSource, prefix: "/w" });

    assert.strictEqual((await send(handler, kBlockUrl)).nexted, true);
    assert.strictEqual((await send(handler, "/w/notes.unknown")).body, "raw");
  });

  test("picks the content type by longest extension over safe defaults", async() => {
    const custom = createAssetStaticHandler({
      source: kSource,
      contentTypes: {
        ".js": "text/x-override",
        ".voxelmap.json": "application/x-voxelmap"
      }
    });

    for (const [handler, url, expected] of [
      [kHandler, "/assets/notes.unknown", "application/octet-stream"],
      [kHandler, "/assets/page.html", "application/octet-stream"],
      [kHandler, "/assets/code.js", "application/octet-stream"],
      [kHandler, "/assets/icon.svg", "image/svg+xml; charset=utf-8"],
      [kHandler, "/assets/maps/overworld.voxelmap.json", "application/json; charset=utf-8"],
      [custom, "/assets/maps/overworld.voxelmap.json", "application/x-voxelmap"],
      [custom, "/assets/code.js", "text/x-override; charset=utf-8"],
      [custom, kBlockUrl, "image/png"]
    ] as const) {
      const { headers } = await send(handler, url);

      assert.strictEqual(headers["content-type"], expected, url);
    }

    const override = createAssetStaticHandler({
      source: kSource,
      contentTypes: { ".png": "image/override" }
    });
    const { headers } = await send(override, kBlockUrl);
    assert.strictEqual(headers["content-type"], "image/override");
  });

  test("answers HEAD without a body and refuses a write method", async() => {
    const head = await send(kHandler, kBlockUrl, { method: "HEAD" });
    const post = await send(kHandler, kBlockUrl, { method: "POST" });

    assert.strictEqual(head.status, 200);
    assert.strictEqual(head.headers["content-length"], "9");
    assert.strictEqual(head.body, "");
    assert.strictEqual(post.status, 405);
    assert.strictEqual(post.headers.allow, "GET, HEAD");
  });

  test("answers conditional and range requests", async() => {
    const { etag } = (await send(kHandler, kBlockUrl)).headers;
    assert.ok(etag !== undefined && !etag.startsWith("W/"));

    const cached = await send(kHandler, kBlockUrl, {
      headers: { "if-none-match": etag }
    });
    const range = await send(kHandler, kBlockUrl, {
      headers: { range: "bytes=0-2" }
    });

    assert.strictEqual(cached.status, 304);
    assert.strictEqual(cached.body, "");
    assert.strictEqual(range.status, 206);
    assert.strictEqual(range.headers["content-range"], "bytes 0-2/9");
    assert.strictEqual(range.body, "png");
  });

  test("maps an ignored path and a source failure to a status", async() => {
    const source = new MemoryAssetSource([[".git/config", bytes("secret")]]);
    source.isIgnored = (path) => path.startsWith(".git/");
    const handler = createAssetStaticHandler({ source });
    assert.strictEqual((await send(handler, "/assets/.git/config")).status, 404);

    for (const [error, status] of [
      [new AssetPathEscapeError("link/a.txt"), 403],
      [new Error("disk on fire"), 500]
    ] as const) {
      source.read = () => Promise.reject(error);

      assert.strictEqual((await send(handler, "/assets/link/a.txt")).status, status);
    }
  });
});
