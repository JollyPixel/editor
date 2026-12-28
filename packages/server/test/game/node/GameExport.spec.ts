// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  strFromU8,
  unzipSync
} from "fflate";
import {
  PlayerBundle,
  PlayerPage,
  physicsImport
} from "@jolly-pixel/game";

// Import Internal Dependencies
import { GameExport } from "#src/game/node/GameExport.ts";
import { ProjectRightRefusedError } from "#src/project/errors/ProjectRightRefusedError.ts";
import {
  GAME_ACCESS,
  GameProject,
  gameAccount,
  playedProject,
  type InstalledPhysics
} from "../../helpers/gameProject.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

interface ExportOptions {
  role?: string;
  physics?: InstalledPhysics;
}

interface ExportedGame {
  fileName: string;
  files: Record<string, string>;
  manifest: any;
}

async function exportGame(
  project: GameProject,
  start: string,
  options: ExportOptions = {}
): Promise<ExportedGame> {
  const gameExport = new GameExport({
    project: {
      access: GAME_ACCESS,
      game: { start },
      name: "Quest",
      ...playedProject(options.physics)
    },
    backend: project.backend,
    player: {
      bundle: async() => new PlayerBundle({
        page: "<html><head></head></html>",
        files: []
      })
    }
  });
  const zip = await gameExport.export(
    gameAccount(options.role ?? "publisher"),
    "reachable"
  );
  const files = Object.fromEntries(
    Object.entries(unzipSync(Buffer.concat(await zip.toArray())))
      .map(([path, bytes]) => [path, strFromU8(bytes)])
  );

  return {
    fileName: gameExport.fileName,
    files,
    manifest: JSON.parse(files["game.json"])
  };
}

describe("GameExport", () => {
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
    const { fileName, files, manifest } = await exportGame(project, scene, { physics });

    const { imports } = PlayerPage.parse(files["index.html"]);
    assert.equal(fileName, "Quest-game.zip");
    assert.equal(manifest.physics.engine, physics.engine);
    assert.equal(imports[physicsImport(physics.engine)], "./physics/backend.js");
    assert.equal(files["physics/backend.js"], "jolt");
  });

  test("refuses a role without the export right", async() => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");

    await assert.rejects(
      exportGame(project, scene, { role: "player" }),
      ProjectRightRefusedError
    );
  });
});
