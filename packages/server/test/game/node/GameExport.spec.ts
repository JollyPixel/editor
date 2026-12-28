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
import type { GameExportAssets } from "#src/game/api.ts";
import { GameBuildError } from "#src/game/errors/GameBuildError.ts";
import { GameExportError } from "#src/game/errors/GameExportError.ts";
import { GamePlayerError } from "#src/game/errors/GamePlayerError.ts";
import { GameExport } from "#src/game/node/GameExport.ts";
import { physicsImport } from "#src/game/PhysicsImports.ts";
import { PlayerPage } from "#src/game/PlayerPage.ts";
import { ProjectRightRefusedError } from "#src/project/errors/ProjectRightRefusedError.ts";
import type { PhysicsEngine } from "#src/project/ProjectSections.ts";
import {
  GAME_ACCESS,
  GAME_SETTINGS,
  GameProject,
  gameAccount,
  playedProject,
  type InstalledPhysics
} from "../../helpers/gameProject.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kPage = [
  "<html><head>",
  "<script type=\"importmap\">{\"imports\":{\"three\":\"../assets/three.js\"}}</script>",
  "<script type=\"module\" crossorigin src=\"../assets/play.js\"></script>",
  "<link rel=\"stylesheet\" href=\"../assets/play.css\">",
  "</head><body></body></html>"
].join("\n");

interface ExportOptions {
  assets?: GameExportAssets;
  role?: string;
  page?: string;
  physics?: InstalledPhysics;
}

interface ExportedGame {
  fileName: string;
  engines: PhysicsEngine[];
  files: Record<string, string>;
  manifest: any;
  paths: string[];
}

async function exportGame(
  project: GameProject,
  start: string | null,
  options: ExportOptions = {}
): Promise<ExportedGame> {
  const { assets = "reachable", role = "publisher", page = kPage } = options;
  const engines: PhysicsEngine[] = [];
  const gameExport = new GameExport({
    project: {
      access: GAME_ACCESS,
      game: { start },
      name: "Quest",
      ...playedProject(options.physics)
    },
    backend: project.backend,
    player: {
      bundle: async(used) => {
        engines.push(...used);

        return {
          page,
          files: new Map([["assets/play.js", strToU8("play()")]])
        };
      }
    }
  });
  const zip = await gameExport.export(gameAccount(role), assets);
  const files = Object.fromEntries(
    Object.entries(unzipSync(Buffer.concat(await zip.toArray())))
      .map(([path, bytes]) => [path, strFromU8(bytes)])
  );
  const manifest = JSON.parse(files["game.json"]);

  return {
    fileName: gameExport.fileName,
    engines,
    files,
    manifest,
    paths: manifest.assets.assets.map(({ path }: { path: string; }) => path).sort()
  };
}

describe("GameExport", () => {
  test("zips the player for its physics engine, game.json and each build at its Play URL", async() => {
    await using project = await GameProject.open();
    const texture = await project.create("textures/my grass.png", "png");
    const map = await project.create("maps/overworld.voxelmap.json");
    const scene = await project.createUsing(
      "levels/arena.scene.json",
      { id: texture, kind: "texture" },
      { id: map, kind: "voxelmap" }
    );
    const played = project.game.playable(gameAccount("publisher")).manifest(scene);

    const { fileName, engines, files, manifest, paths } = await exportGame(project, scene);

    const grass = manifest.artifacts[texture];
    assert.equal(fileName, "Quest-game.zip");
    assert.deepEqual(engines, ["rapier"]);
    assert.deepEqual(paths, ["levels/arena.scene.json", "textures/my grass.png"]);
    assert.equal(manifest.start, scene);
    assert.equal(grass, played.artifacts[texture]);
    for (const { physics, loop, runtimeOptions } of [manifest, played]) {
      assert.deepEqual({ physics, loop, runtimeOptions }, GAME_SETTINGS);
    }
    assert.equal(files[decodeURIComponent(grass)], "png");
    assert.equal(files["assets/play.js"], "play()");
    assert.equal(files["index.html"], [
      "<html><head><script type=\"importmap\">" +
      "{\"imports\":{\"three\":\"./assets/three.js\"}}</script>" +
      "<meta name=\"jolly-game\" content=\"exported\">",
      "<script type=\"module\" crossorigin src=\"./assets/play.js\"></script>",
      "<link rel=\"stylesheet\" href=\"./assets/play.css\">",
      "</head><body></body></html>"
    ].join("\n"));
  });

  test("ships the physics engine the project installs, and refuses without it", async() => {
    await using folder = await TempFolder.create();
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    const physics = { engine: "@acme/physics.jolt", root: folder.path };

    await assert.rejects(exportGame(project, scene, { physics }), {
      name: "GameExportError",
      message: "the project has no physics engine \"@acme/physics.jolt\" installed"
    });
    await folder.installPhysics(
      physics.engine,
      { module: "./dist/backend.js", label: "Jolt" },
      "jolt"
    );
    const { engines, files, manifest } = await exportGame(project, scene, { physics });

    const { imports } = PlayerPage.parse(files["index.html"]);
    assert.deepEqual(engines, [physics.engine]);
    assert.equal(manifest.physics.engine, physics.engine);
    assert.equal(imports[physicsImport(physics.engine)], "./physics/backend.js");
    assert.equal(files["physics/backend.js"], "jolt");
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

  test("refuses a role without the export right, an unusable default scene or player page", async() => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    const texture = await project.create("textures/grass.png", "png");

    await assert.rejects(exportGame(project, scene, { role: "player" }), ProjectRightRefusedError);
    for (const start of [null, texture, "missing"]) {
      await assert.rejects(exportGame(project, start), GameExportError, `${start}`);
    }
    await assert.rejects(
      exportGame(project, scene, { page: kPage.replaceAll("../", "./") }),
      GamePlayerError
    );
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
