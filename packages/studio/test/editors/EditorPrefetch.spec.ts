// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { EditorPrefetch } from "../../src/editors/EditorPrefetch.ts";

// CONSTANTS
const kBase = "http://localhost/studio/";
const kPage = `<!doctype html>
<html>
<head>
  <script type="module" crossorigin src="./assets/index-a1.js"></script>
  <link rel="modulepreload" crossorigin href="../../assets/ui-d4.js">
  <link rel="stylesheet" crossorigin href="./assets/index-c3.css">
  <link rel="icon" href="./favicon.svg">
</head>
<body><canvas></canvas></body>
</html>`;

describe("EditorPrefetch", () => {
  test("downloads the eager files of each page it reads, shared ones once", async(t) => {
    const requested: string[] = [];
    t.mock.method(globalThis, "fetch", async(request: string | URL) => {
      const { href, pathname } = new URL(request);
      requested.push(href.slice(kBase.length));
      if (pathname.includes("/pixel-art/")) {
        throw new TypeError("Failed to fetch");
      }
      if (pathname.includes("/scene/")) {
        return new Response(kPage, { status: 404 });
      }

      return new Response(pathname.endsWith("/") ? kPage : "export {};");
    });

    await new EditorPrefetch(
      ["pixel-art", "scene", "voxel-map", "voxel-model"].map((name) => {
        return { name };
      }),
      kBase
    ).run();

    assert.deepEqual(requested.sort(), [
      "assets/ui-d4.js",
      "editors/pixel-art/",
      "editors/scene/",
      "editors/voxel-map/",
      "editors/voxel-map/assets/index-a1.js",
      "editors/voxel-map/assets/index-c3.css",
      "editors/voxel-model/",
      "editors/voxel-model/assets/index-a1.js",
      "editors/voxel-model/assets/index-c3.css"
    ]);
  });
});
