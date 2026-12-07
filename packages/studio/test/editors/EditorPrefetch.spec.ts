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
const kVoxelMapPage = `<!doctype html>
<html>
<head>
  <script type="module" crossorigin src="./assets/index-a1.js"></script>
  <link rel="modulepreload" crossorigin href="./assets/three-b2.js">
  <link rel="stylesheet" crossorigin href="./assets/index-c3.css">
  <link rel="icon" href="./favicon.svg">
</head>
<body><canvas></canvas></body>
</html>`;

const kSharedChunkPage = `<!doctype html>
<html>
<head>
  <script type="module" crossorigin src="./assets/index-a1.js"></script>
  <link rel="modulepreload" crossorigin href="../../assets/ui-d4.js">
</head>
</html>`;

function editor(
  name: string
) {
  return {
    name,
    package: `@jolly-pixel/editor.${name}`,
    kinds: [name]
  };
}

describe("EditorPrefetch", () => {
  test("downloads each editor page and its eager files", async(t) => {
    const requested: string[] = [];
    t.mock.method(globalThis, "fetch", async(request: string | URL) => {
      const input = new URL(request);
      requested.push(input.href);

      return new Response(
        input.pathname.endsWith("/") ? kVoxelMapPage : "export {};"
      );
    });

    await new EditorPrefetch([editor("voxel-map")], kBase).run();

    assert.deepStrictEqual(requested.sort(), [
      "http://localhost/studio/editors/voxel-map/",
      "http://localhost/studio/editors/voxel-map/assets/index-a1.js",
      "http://localhost/studio/editors/voxel-map/assets/index-c3.css",
      "http://localhost/studio/editors/voxel-map/assets/three-b2.js"
    ]);
  });

  test("downloads a file that several editors share only once", async(t) => {
    const requested: string[] = [];
    t.mock.method(globalThis, "fetch", async(request: string | URL) => {
      const input = new URL(request);
      requested.push(input.href);

      return new Response(
        input.pathname.endsWith("/") ? kSharedChunkPage : "export {};"
      );
    });

    await new EditorPrefetch(
      [editor("voxel-map"), editor("voxel-model")],
      kBase
    ).run();

    assert.equal(
      requested.filter((url) => url === "http://localhost/studio/assets/ui-d4.js").length,
      1
    );
  });

  test("keeps prefetching the other editors when one page fails", async(t) => {
    const requested: string[] = [];
    t.mock.method(globalThis, "fetch", async(request: string | URL) => {
      const input = new URL(request);
      requested.push(input.href);
      if (input.pathname.startsWith("/studio/editors/pixel-art/")) {
        throw new TypeError("Failed to fetch");
      }
      if (input.pathname.startsWith("/studio/editors/voxel-model/")) {
        return new Response("", { status: 404 });
      }

      return new Response(
        input.pathname.endsWith("/") ? kVoxelMapPage : "export {};"
      );
    });

    await new EditorPrefetch(
      [editor("pixel-art"), editor("voxel-model"), editor("voxel-map")],
      kBase
    ).run();

    assert.equal(
      requested.filter((url) => url.includes("/voxel-map/assets/")).length,
      3
    );
  });
});
