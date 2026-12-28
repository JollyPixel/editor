// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  INDEX_HTML,
  listen,
  PASSED_ON_STATUS,
  voxelMapEditor
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { PageInput } from "../../../vite/pages/PageInput.ts";
import { ServedPages } from "../../../vite/pages/ServedPages.ts";
import { devServer } from "../../helpers/devServer.ts";
import {
  builtEditor,
  editorSources
} from "../../helpers/editorPages.ts";
import { TempDir } from "../../helpers/tempDir.ts";

describe("ServedPages", () => {
  test("hands a share page the compiled source page, or the built one", async() => {
    await using dir = await TempDir.create();
    await using sources = await editorSources("export {};\n");
    await using editor = await builtEditor();
    await using server = await devServer(dir.root);
    const compiled = voxelMapEditor(editor.dist, {
      page: {
        kind: "source",
        html: sources.path("index.html")
      }
    });
    const built = voxelMapEditor(editor.dist, { name: "built" });
    const pages = new ServedPages(
      server.vite,
      PageInput.editors(dir.root, [compiled, built])
    );

    const html = await pages.html(compiled);

    assert.match(html, /<script type="module" src="\/@vite\/client">/);
    assert.match(html, /src="\/@fs\/[^"]+\/src\/index\.ts"/);
    assert.equal(await pages.html(built), INDEX_HTML);
  });

  test("hands a claimed shell page to its owner, with root URLs for the files it loads", async() => {
    await using dir = await TempDir.create({
      "pages/play.html": "<link rel=\"stylesheet\" href=\"../main.css\">" +
        "<script type=\"module\" src=\"../src/play/index.ts\"></script>",
      "pages/share.html": "<title>Share</title>"
    });
    await using dev = await devServer(dir.root);
    const pages = new ServedPages(
      dev.vite,
      PageInput.shell(dir.root, {
        play: "pages/play.html",
        share: "pages/share.html"
      })
    );
    await using server = await listen(pages.middleware);

    assert.equal((await server.fetch("/play/")).status, 200);
    const html = await pages.claim("play")();

    assert.equal((await server.fetch("/play/")).status, PASSED_ON_STATUS);
    assert.equal((await server.fetch("/share/")).status, 200);
    assert.match(html, /href="\/main\.css"/);
    assert.match(html, /src="\/src\/play\/index\.ts"/);
    assert.throws(() => pages.claim("preview"), /"\/preview\/"/);
  });
});
