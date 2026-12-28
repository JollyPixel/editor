// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  BUNDLE,
  INDEX_HTML
} from "@jolly-pixel/server/testing";
import { build } from "vite";

// Import Internal Dependencies
import { editorPages } from "../../../vite/pages/editorPages.ts";
import { devServer } from "../../helpers/devServer.ts";
import {
  builtEditor,
  EDITOR_CSS,
  editorSources,
  voxelMapPages
} from "../../helpers/editorPages.ts";
import { TempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kScriptUrl = /(?:src|href)="([^"]+\.js)"/g;
const kServedScript = /<script type="module" src="(\/@fs\/[^"]+)"/;
const kStudioModule = "virtual:studio-module";

describe("editorPages", () => {
  let editor: Awaited<ReturnType<typeof builtEditor>>;
  let dir: TempDir;

  before(async() => {
    editor = await builtEditor();
    dir = await TempDir.create({
      "index.html": "<script type=\"module\" src=\"./main.ts\"></script>",
      "pages/about.html": "<script type=\"module\" src=\"../main.ts\"></script>",
      "main.ts": "import { mount } from \"./shared.ts\";\nmount(\"studio\");\n",
      "shared.ts": "export function mount(name: string) {\n  document.title = name;\n}\n"
    });
  });

  after(async() => {
    await editor[Symbol.asyncDispose]();
    await dir[Symbol.asyncDispose]();
  });

  function buildStudio(
    outDir: string,
    html?: string
  ) {
    return build({
      root: dir.root,
      base: "./",
      configFile: false,
      logLevel: "silent",
      build: {
        outDir
      },
      plugins: [
        editorPages(voxelMapPages(editor.dist, html), {
          shellPages: {
            about: "pages/about.html"
          }
        })
      ]
    });
  }

  async function assetScripts(
    outDir: string,
    page: string
  ): Promise<string[]> {
    const scripts = Array.from(
      (await dir.read(`${outDir}/${page}`)).matchAll(kScriptUrl),
      ([, url]) => path.posix.join(path.posix.dirname(page), url)
    );
    assert.ok(scripts.length > 0, page);
    assert.ok(scripts.every((script) => script.startsWith("assets/")), page);

    return scripts;
  }

  test("serves the built editor pages on the dev server", async() => {
    await using server = await devServer(
      dir.root,
      [editorPages(voxelMapPages(editor.dist))]
    );

    const response = await server.fetch("/editors/voxel-map/");

    assert.equal(response.status, 200);
    assert.equal(await response.text(), INDEX_HTML);
  });

  test("compiles an editor page on the dev server with the studio's plugins", async() => {
    await using sources = await editorSources(
      `import value from "${kStudioModule}";\ndocument.title = value;\n`
    );
    await using server = await devServer(dir.root, [
      editorPages(voxelMapPages(editor.dist, sources.path("index.html"))),
      {
        name: "studio-module",
        resolveId: (id) => (id === kStudioModule ? `\0${id}` : null),
        load: (id) => (
          id === `\0${kStudioModule}` ? "export default \"studio\";" : null
        )
      }
    ]);

    const html = await (await server.fetch("/editors/voxel-map/")).text();
    const script = kServedScript.exec(html)?.[1];
    assert.ok(script, html);
    const entry = await server.fetch(script);

    assert.equal(entry.status, 200);
    assert.match(await entry.text(), /__x00__virtual:studio-module/);
    const stylesheet = await server.fetch("/editors/voxel-map/main.css");
    assert.equal(await stylesheet.text(), EDITOR_CSS);
  });

  test("builds the shell pages into their route and copies the built editor pages", async() => {
    await buildStudio("out");

    await assetScripts("out", "about/index.html");
    assert.equal(await dir.read("out/editors/voxel-map/index.html"), INDEX_HTML);
    assert.equal(await dir.read("out/editors/voxel-map/assets/index.js"), BUNDLE);
  });

  test("compiles an editor page with the shell into shared chunks", async() => {
    await using sources = await editorSources("");
    const shared = path.relative(sources.path("src"), dir.path("shared.ts")).replaceAll("\\", "/");
    await sources.write(
      "src/index.ts",
      `import { mount } from "${shared}";\nmount("editor");\n`
    );

    await buildStudio("compiled", sources.path("index.html"));
    const shellScripts = await assetScripts("compiled", "index.html");
    const editorScripts = await assetScripts("compiled", "editors/voxel-map/index.html");

    assert.ok(shellScripts.some((script) => editorScripts.includes(script)));
    assert.match(
      await dir.read("compiled/editors/voxel-map/index.html"),
      /href="\.\.\/\.\.\/assets\/[^"]+\.css"/
    );
    assert.equal(await dir.read("compiled/editors/voxel-map/main.css"), EDITOR_CSS);
  });

  test("rejects an editor page with a root-absolute URL", async() => {
    await using sources = await TempDir.create({
      "index.html": "<script type=\"module\" src=\"/src/index.ts\"></script>"
    });

    await assert.rejects(
      buildStudio("rejected", sources.path("index.html")),
      /"\/src\/index\.ts": studio pages use relative URLs/
    );
  });
});
