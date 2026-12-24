// Import Node.js Dependencies
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import { createLogger } from "vite";

// Import Internal Dependencies
import { DevPlayer } from "../../../vite/player/DevPlayer.ts";
import { TempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kBuiltAt = new Date("2026-01-01T00:00:00.000Z");
const kEditedAt = new Date("2026-01-01T01:00:00.000Z");
const kScriptSource = /<script type="module" crossorigin src="\.\.\/([^"]+)"/;

describe("DevPlayer", () => {
  let dir: TempDir;
  let builds: number;
  let player: DevPlayer;
  let nodeEnv: string | undefined;

  before(() => {
    nodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
  });

  after(() => {
    process.env.NODE_ENV = nodeEnv;
  });

  beforeEach(async() => {
    dir = await TempDir.create({
      "pages/play.html": "<!DOCTYPE html><html><head><title>Game</title></head>" +
        "<body><script type=\"module\" src=\"../src/main.ts\"></script></body></html>",
      "node_modules/flavour/package.json": JSON.stringify({
        name: "flavour",
        type: "module",
        exports: {
          ".": {
            development: "./development.js",
            default: "./production.js"
          }
        }
      }),
      "node_modules/flavour/development.js": "export const flavour = \"development flavour\";\n",
      "node_modules/flavour/production.js": "export const flavour = \"production flavour\";\n"
    });
    await fs.utimes(dir.path("pages/play.html"), kBuiltAt, kBuiltAt);
    await writeMain("first", kBuiltAt);
    builds = 0;
    player = new DevPlayer({
      root: dir.root,
      plugins: [
        {
          name: "count-builds",
          buildStart: () => {
            builds++;
          }
        }
      ],
      logger: createLogger("silent")
    });
  });

  afterEach(() => dir[Symbol.asyncDispose]());

  async function writeMain(
    title: string,
    modifiedAt: Date
  ): Promise<void> {
    const file = await dir.write("src/main.ts", [
      "import { flavour } from \"flavour\";",
      `document.title = "${title}";`,
      "document.body.dataset.flavour = flavour;",
      "if (import.meta.env.DEV || process.env.NODE_ENV !== \"production\") {",
      "  document.body.dataset.branch = \"development branch\";",
      "}"
    ].join("\n"));
    await fs.utimes(file, modifiedAt, modifiedAt);
  }

  async function bundledScript(): Promise<string> {
    const { page, files } = await player.bundle();
    const script = kScriptSource.exec(page)?.[1];
    assert.ok(script !== undefined, page);

    return new TextDecoder().decode(files.get(script));
  }

  test("bundles a production build of the play page from the dev server's process", async() => {
    const code = await bundledScript();

    assert.match(code, /first/);
    assert.match(code, /production flavour/);
    assert.doesNotMatch(code, /development flavour|development branch/);
  });

  test("builds once until a module of the player changes", async() => {
    await Promise.all([player.bundle(), player.bundle()]);
    await player.bundle();
    assert.equal(builds, 1);

    await writeMain("second edit", kEditedAt);
    assert.match(await bundledScript(), /second edit/);
    assert.equal(builds, 2);
  });

  test("builds again after a failed build", async() => {
    await dir.write("src/main.ts", "document.title = ;");
    await assert.rejects(player.bundle());

    await writeMain("fixed", kEditedAt);

    assert.match(await bundledScript(), /fixed/);
  });
});
