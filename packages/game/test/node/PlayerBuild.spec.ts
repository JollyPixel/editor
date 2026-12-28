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

// Import Internal Dependencies
import { PLAYER_MODULES } from "#src/node/playerModules.ts";
import { PlayerBuild } from "#src/node/PlayerBuild.ts";
import { PlayerPage } from "#src/play/PlayerPage.ts";
import { TempFolder } from "../helpers/tempFolder.ts";

// CONSTANTS
const kBuiltAt = new Date("2026-01-01T00:00:00.000Z");
const kEditedAt = new Date("2026-01-01T01:00:00.000Z");
const kScriptSource = /<script type="module" crossorigin src="\.\/([^"]+)"/;

describe("PlayerBuild", () => {
  let dir: TempFolder;
  let builds: number;
  let player: PlayerBuild;
  let nodeEnv: string | undefined;

  before(() => {
    nodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
  });

  after(() => {
    process.env.NODE_ENV = nodeEnv;
  });

  beforeEach(async() => {
    dir = await TempFolder.create();
    for (const [file, content] of Object.entries({
      "node_modules/flavour/package.json": {
        name: "flavour",
        type: "module",
        exports: {
          ".": {
            development: "./development.js",
            default: "./production.js"
          }
        }
      },
      "node_modules/flavour/development.js": "export const flavour = \"development flavour\";\n",
      "node_modules/flavour/production.js": "export const flavour = \"production flavour\";\n"
    })) {
      await dir.write(file, content);
    }
    const page = await dir.write(
      "index.html",
      "<!DOCTYPE html><html><head><title>Game</title></head>" +
      "<body><script type=\"module\" src=\"./src/main.ts\"></script></body></html>"
    );
    await fs.utimes(page, kBuiltAt, kBuiltAt);
    for (const file of new Set(Object.values(PLAYER_MODULES))) {
      const module = await dir.write(
        `src/player/modules/${file}`,
        `export { flavour } from "flavour";\nexport const name = "${file}";\n`
      );
      await fs.utimes(module, kBuiltAt, kBuiltAt);
    }
    await writeMain("first", kBuiltAt);
    builds = 0;
    player = new PlayerBuild({
      root: dir.path,
      plugins: [
        {
          name: "count-builds",
          config: () => {
            return { logLevel: "silent" };
          },
          buildStart: () => {
            builds++;
          }
        }
      ]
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
      "}",
      "if (import.meta.env.JOLLY_EXPORT !== true) {",
      "  document.body.dataset.host = \"studio only\";",
      "}"
    ].join("\n"));
    await fs.utimes(file, modifiedAt, modifiedAt);
  }

  async function bundledCode(): Promise<string> {
    const { page, files } = await player.bundle();
    const script = kScriptSource.exec(page)?.[1];
    assert.ok(script !== undefined && files.has(script), page);

    return Array.from(
      files.values(),
      (bytes) => new TextDecoder().decode(bytes)
    ).join("\n");
  }

  test("bundles a production build of an exported game's page from the dev server's process", async() => {
    const code = await bundledCode();

    assert.match(code, /first/);
    assert.match(code, /production flavour/);
    assert.doesNotMatch(code, /development flavour|development branch|studio only/);
  });

  test("maps each script module beside the page, and lists what only one physics engine loads", async() => {
    const { page, files, physics } = await player.bundle();

    const { imports } = PlayerPage.parse(page);
    assert.deepEqual(Object.keys(imports).sort(), Object.keys(PLAYER_MODULES).sort());
    for (const url of Object.values(imports)) {
      assert.ok(files.has(url.replace("./", "")), url);
    }
    assert.deepEqual(physics, {
      rapier: [imports["jolly:physics/rapier"].slice(2)],
      box3d: [imports["jolly:physics/box3d"].slice(2)]
    });
  });

  test("builds once until a module of the player changes", async() => {
    await Promise.all([player.bundle(), player.bundle()]);
    await player.bundle();
    assert.equal(builds, 1);

    await writeMain("second edit", kEditedAt);
    assert.match(await bundledCode(), /second edit/);
    assert.equal(builds, 2);
  });

  test("builds again after a failed build", async() => {
    await dir.write("src/main.ts", "document.title = ;");
    await assert.rejects(player.bundle());

    await writeMain("fixed", kEditedAt);

    assert.match(await bundledCode(), /fixed/);
  });
});
