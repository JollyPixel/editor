// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  strFromU8,
  strToU8,
  unzipSync
} from "fflate";

// Import Internal Dependencies
import { GameBuildError } from "#src/errors/GameBuildError.ts";
import { GameExportError } from "#src/errors/GameExportError.ts";
import { GameArchive } from "#src/export/GameArchive.ts";
import { PlayerBundle } from "#src/export/PlayerBundle.ts";
import { physicsImport } from "#src/manifest/PhysicsImports.ts";
import {
  BUILT_IN_PHYSICS_ONLY,
  type PhysicsModules
} from "#src/play/PhysicsModules.ts";
import { PlayerPage } from "#src/play/PlayerPage.ts";
import type { GameExportAssets } from "#src/routes/gameRoutes.ts";
import { GameProject } from "../helpers/gameProject.ts";
import { MOON_SETTINGS } from "../helpers/gameSettings.ts";

// CONSTANTS
const kPlayer = new PlayerBundle({
  page: "<html><head><script type=\"importmap\">{\"imports\":{" +
    "\"three\":\"./assets/three.js\"," +
    "\"jolly:physics/rapier\":\"./assets/rapier.js\"," +
    "\"jolly:physics/box3d\":\"./assets/box3d.js\"}}</script></head></html>",
  files: ["play", "rapier", "box3d"].map(
    (name) => [`assets/${name}.js`, strToU8(name)] as const
  ),
  physics: {
    rapier: ["assets/rapier.js"],
    box3d: ["assets/box3d.js"]
  }
});

interface ExportOptions {
  assets?: GameExportAssets;
  engine?: string;
  physicsModules?: PhysicsModules;
}

interface ExportedGame {
  files: Record<string, string>;
  manifest: any;
  paths: string[];
}

async function exportGame(
  project: GameProject,
  start: string | null,
  options: ExportOptions = {}
): Promise<ExportedGame> {
  const { physics } = MOON_SETTINGS;
  const archive = new GameArchive({
    backend: project.backend,
    settings: {
      ...MOON_SETTINGS,
      physics: {
        ...physics,
        engine: options.engine ?? physics.engine
      },
      game: { start }
    },
    physicsModules: options.physicsModules ?? BUILT_IN_PHYSICS_ONLY
  });
  const chunks: Uint8Array[] = [];
  for await (const chunk of await archive.zip(async() => kPlayer, options.assets ?? "reachable")) {
    chunks.push(chunk);
  }
  const files = Object.fromEntries(
    Object.entries(unzipSync(Buffer.concat(chunks)))
      .map(([path, bytes]) => [path, strFromU8(bytes)])
  );
  const manifest = JSON.parse(files["game.json"]);

  return {
    files,
    manifest,
    paths: manifest.assets.assets.map(({ path }: { path: string; }) => path).sort()
  };
}

describe("GameArchive", () => {
  test("zips the player with its physics engine only, game.json and each build at its Play URL", async() => {
    await using project = await GameProject.open();
    const texture = await project.create("textures/my grass.png", "png");
    const map = await project.create("maps/overworld.voxelmap.json");
    const scene = await project.createUsing(
      "levels/arena.scene.json",
      { id: texture, kind: "texture" },
      { id: map, kind: "voxelmap" }
    );
    const played = project.playable().manifest(scene);

    const { files, manifest, paths } = await exportGame(project, scene);

    const grass = manifest.artifacts[texture];
    assert.deepEqual(paths, ["levels/arena.scene.json", "textures/my grass.png"]);
    assert.equal(manifest.start, scene);
    assert.equal(grass, played.artifacts[texture]);
    for (const { physics, loop, runtimeOptions } of [manifest, played]) {
      assert.deepEqual({ physics, loop, runtimeOptions }, MOON_SETTINGS);
    }
    assert.equal(files[decodeURIComponent(grass)], "png");
    assert.deepEqual(
      Object.keys(files).filter((path) => path.startsWith("assets/")),
      ["assets/play.js", "assets/rapier.js"]
    );
    assert.deepEqual(PlayerPage.parse(files["index.html"]).imports, {
      three: "./assets/three.js",
      "jolly:physics/rapier": "./assets/rapier.js"
    });
  });

  test("keeps every scene and what they build from, dropping the other assets unbuilt", async() => {
    await using project = await GameProject.open();
    const grass = await project.create("textures/grass.png", "png");
    const concept = await project.create("references/concept.png", "png");
    await project.create("textures/unused.png", "png");
    await project.create("scripts/Broken.ts", "import \"lodash\";");
    const blockset = await project.createUsing(
      "maps/overworld.blockset.json",
      { id: grass, kind: "texture" }
    );
    const figure = await project.createUsing(
      "models/man.figure.json",
      { id: concept, kind: "texture" }
    );
    const scene = await project.createUsing(
      "levels/arena.scene.json",
      { id: blockset, kind: "blockset" },
      { id: figure, kind: "figure" }
    );
    await project.create("levels/secret.scene.json");

    assert.deepEqual((await exportGame(project, scene)).paths, [
      "levels/arena.scene.json",
      "levels/secret.scene.json",
      "maps/overworld.blockset.json",
      "models/man.figure.json",
      "textures/grass.png"
    ]);
  });

  test("keeps imported scripts, named in the import map, and the files under a model's folder", async() => {
    await using project = await GameProject.open();
    const code = "import { zero } from \"./math/vector.js\";";
    const vector = await project.create("scripts/math/vector.ts", "export const zero = 0;");
    const player = await project.create("scripts/Player.ts", code);
    const ship = await project.create("models/ship.obj", "o ship");
    await project.create("models/ship.png", "png");
    await project.create("models/textures/hull.png", "png");
    await project.create("models/Spin.ts", "export {};");
    await project.create("props/crate.png", "png");
    const scene = await project.createUsing(
      "levels/arena.scene.json",
      { id: player, kind: "script" },
      { id: ship, kind: "model" }
    );

    const { files, manifest: { artifacts }, paths } = await exportGame(project, scene);

    const { imports } = PlayerPage.parse(files["index.html"]);
    assert.deepEqual(paths, [
      "levels/arena.scene.json",
      "models/ship.obj",
      "models/ship.png",
      "models/textures/hull.png",
      "scripts/Player.ts",
      "scripts/math/vector.ts"
    ]);
    assert.equal(files["modules/scripts/math/vector.ts.js"], "export const zero = 0;");
    assert.equal(files["modules/scripts/Player.ts.js"], code);
    assert.equal(imports["./modules/scripts/math/vector"], `./${artifacts[vector]}`);
    assert.equal(imports["./modules/scripts/Player.ts"], `./${artifacts[player]}`);
  });

  test("keeps every buildable asset when asked for all of them", async() => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    await project.create("textures/unused.png", "png");
    await project.create("maps/overworld.voxelmap.json");

    assert.deepEqual(
      (await exportGame(project, scene, { assets: "all" })).paths,
      ["levels/arena.scene.json", "textures/unused.png"]
    );
  });

  test("ships an installed physics engine, refuses a missing one before the player is built", async(t) => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    const engine = "@acme/physics.jolt";

    const { files } = await exportGame(project, scene, {
      engine,
      physicsModules: {
        module: async(name) => strToU8(name)
      }
    });
    const refused = new GameArchive({
      backend: project.backend,
      settings: {
        ...MOON_SETTINGS,
        physics: { ...MOON_SETTINGS.physics, engine },
        game: { start: scene }
      },
      physicsModules: BUILT_IN_PHYSICS_ONLY
    });

    assert.equal(files["physics/backend.js"], engine);
    assert.deepEqual(PlayerPage.parse(files["index.html"]).imports, {
      three: "./assets/three.js",
      [physicsImport(engine)]: "./physics/backend.js"
    });
    const player = t.mock.fn(async() => kPlayer);
    await assert.rejects(refused.zip(player, "reachable"), {
      name: "GameExportError",
      message: `the project has no physics engine "${engine}" installed`
    });
    assert.equal(player.mock.callCount(), 0);
  });

  test("refuses a start that is no scene", async() => {
    await using project = await GameProject.open();
    const texture = await project.create("textures/grass.png", "png");

    for (const start of [null, texture, "missing"]) {
      await assert.rejects(exportGame(project, start), GameExportError, `${start}`);
    }
  });

  test("stops the zip on the first reached asset whose build fails, naming it", async() => {
    await using project = await GameProject.open();
    const script = await project.create("scripts/Player.ts", "import \"lodash\";");
    const scene = await project.createUsing(
      "levels/arena.scene.json",
      { id: script, kind: "script" }
    );

    await assert.rejects(
      exportGame(project, scene),
      new GameBuildError("scripts/Player.ts", new Error("\"lodash\" cannot be imported"))
    );
  });
});
