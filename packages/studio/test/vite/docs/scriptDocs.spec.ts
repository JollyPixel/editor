// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  DocsBook,
  DocsPage
} from "../../../src/shell/docs/DocsLibrary.ts";
import {
  DOCS_MODULE,
  scriptDocs
} from "../../../vite/docs/scriptDocs.ts";
import { devServer } from "../../helpers/devServer.ts";
import { TempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kReadme = `<img src="./docs/banner.png" alt="Alpha">

![Remote](https://castle.dev/a.png)
`;
const kGuide = "No heading\n![missing](./gone.png)\n";

function outline(
  pages: readonly DocsPage[]
): string[] {
  return pages.map(({ id, title }) => `${id}: ${title}`);
}

describe("scriptDocs", () => {
  let dir: TempDir;
  let server: Awaited<ReturnType<typeof devServer>>;
  let books: readonly DocsBook[];

  before(async() => {
    dir = await TempDir.create({
      "alpha.one/README.md": kReadme,
      "alpha.one/docs/banner.png": "png",
      "alpha.one/docs/asset.md": "# `Asset`\n",
      "alpha.one/docs/systems/world.md": "# World\n",
      "alpha.one/docs/systems/systems.md": "# Systems overview\n",
      "alpha.one/docs/guides/hello-world.md": kGuide,
      "alpha.one/docs/internals/backend.md": "# Backend\n",
      "alpha.one/docs/CHANGELOG.md": "# Changes\n",
      "alpha.one/docs/notes.txt": "not a page"
    });
    server = await devServer(dir.root, [
      scriptDocs(dir.root, [
        "@jolly-pixel/alpha.one",
        "@jolly-pixel/alpha.one/ecs",
        "three"
      ])
    ]);
    books = (await server.vite.ssrLoadModule(DOCS_MODULE)).default;
  });

  after(async() => {
    await server[Symbol.asyncDispose]();
    await dir[Symbol.asyncDispose]();
  });

  test("lists the README then the docs pages, guides first, by folder, without internals", () => {
    assert.deepEqual(
      books.map(({ label, pages, sections }) => [
        label,
        outline(pages),
        sections.map((section) => [section.label, outline(section.pages)])
      ]),
      [
        [
          "Alpha One",
          ["alpha.one/README.md: Introduction", "alpha.one/docs/asset.md: Asset"],
          [
            ["Guides", ["alpha.one/docs/guides/hello-world.md: Hello World"]],
            ["Systems", [
              "alpha.one/docs/systems/systems.md: Systems overview",
              "alpha.one/docs/systems/world.md: World"
            ]]
          ]
        ]
      ]
    );
  });

  test("loads a page's Markdown with its existing images pointing at served files", async() => {
    const markdown = await books[0].pages[0].load();
    const source = /src="([^"]+)"/.exec(markdown)?.[1] ?? "";

    assert.match(source, /.\/docs\/banner\.png$/);
    assert.notEqual(source, "./docs/banner.png");
    assert.ok(await server.vite.transformRequest(source), `${source} is not served`);
    assert.match(markdown, /\(https:\/\/castle\.dev\/a\.png\)/);
    assert.equal(await books[0].sections[0].pages[0].load(), kGuide);
  });
});
