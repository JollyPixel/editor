// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PLAYER_ARCHIVE_PATH,
  zipPlayer
} from "#src/export/PlayerArchive.ts";
import { PlayerBundle } from "#src/export/PlayerBundle.ts";
import { BuiltPlayer } from "#src/node/BuiltPlayer.ts";
import { TempFolder } from "../helpers/tempFolder.ts";

describe("BuiltPlayer", () => {
  test("serves the studio's play page, and bundles the player built for exports", async() => {
    await using shell = await TempFolder.create();
    await shell.write("play/index.html", "played");
    await shell.write(PLAYER_ARCHIVE_PATH, zipPlayer(new PlayerBundle({
      page: "exported",
      files: [["assets/play.js", new TextEncoder().encode("play()")]]
    })));
    const player = new BuiltPlayer(shell.path);

    const { page, files } = await player.bundle();

    assert.equal(await player.html(), "played");
    assert.equal(page, "exported");
    assert.deepEqual([...files.keys()], ["assets/play.js"]);
  });

  test("asks to build the studio when the build is missing", async() => {
    await using shell = await TempFolder.create();

    await assert.rejects(new BuiltPlayer(shell.path).bundle(), {
      name: "GamePlayerError",
      message: /build the studio/
    });
  });
});
