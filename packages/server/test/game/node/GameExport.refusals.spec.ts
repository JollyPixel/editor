// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GameBuildError } from "#src/game/errors/GameBuildError.ts";
import { GameExportError } from "#src/game/errors/GameExportError.ts";
import { GamePlayerError } from "#src/game/errors/GamePlayerError.ts";
import { ProjectRightRefusedError } from "#src/project/errors/ProjectRightRefusedError.ts";
import {
  gameAccount,
  gameProject,
  uses
} from "../../helpers/gameProject.ts";
import {
  BUILT_PLAY_PAGE,
  gameExport
} from "../../helpers/gameExport.ts";

describe("GameExport refusals", () => {
  test("refuses a built play page that loads nothing from the build root", async() => {
    await using project = await gameProject();
    const scene = await project.create("levels/arena.scene.json", "{}");

    await assert.rejects(
      gameExport(project, scene, BUILT_PLAY_PAGE.replaceAll("../", "./"))
        .export(gameAccount("publisher"), "reachable"),
      GamePlayerError
    );
  });

  test("refuses a role without write on studio.$export", async() => {
    await using project = await gameProject();
    const scene = await project.create("levels/arena.scene.json", "{}");

    await assert.rejects(
      gameExport(project, scene).export(gameAccount("player"), "reachable"),
      ProjectRightRefusedError
    );
  });

  test("refuses a project whose default scene is unset or not a scene", async() => {
    await using project = await gameProject();
    const texture = await project.create("textures/grass.png", "png");

    for (const start of [null, texture, "missing"]) {
      await assert.rejects(
        gameExport(project, start).export(
          gameAccount("publisher"),
          "reachable"
        ),
        GameExportError
      );
    }
  });

  test("stops the zip on the first reached asset whose build fails, naming it", async() => {
    await using project = await gameProject();
    const script = await project.create("scripts/Player.ts", "import \"lodash\";");
    const scene = await project.create(
      "levels/arena.scene.json",
      uses({ id: script, kind: "script" })
    );

    const zip = await gameExport(project, scene).export(
      gameAccount("publisher"),
      "reachable"
    );

    await assert.rejects(
      zip.toArray(),
      (error) => error instanceof GameBuildError &&
        error.message === "\"scripts/Player.ts\" cannot be built: \"lodash\" cannot be imported"
    );
  });
});
