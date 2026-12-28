// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { zipSync } from "fflate";

// Import Internal Dependencies
import { GamePlayerError } from "#src/errors/GamePlayerError.ts";
import { PlayerBundle } from "#src/export/PlayerBundle.ts";
import {
  unzipPlayer,
  zipPlayer
} from "#src/export/PlayerArchive.ts";

describe("PlayerArchive", () => {
  test("restores the page, every file the page loads and the files of each physics engine", () => {
    const physics = { rapier: ["assets/play.js"] };
    const bundle = unzipPlayer(zipPlayer(new PlayerBundle({
      page: "<html>play</html>",
      files: [
        ["assets/play.js", new TextEncoder().encode("play()")]
      ],
      physics
    })));

    assert.equal(bundle.page, "<html>play</html>");
    assert.deepEqual(bundle.physics, physics);
    assert.deepEqual(
      Array.from(bundle.files, ([name, bytes]) => [name, new TextDecoder().decode(bytes)]),
      [["assets/play.js", "play()"]]
    );
  });

  test("refuses an archive without the play page", () => {
    assert.throws(
      () => unzipPlayer(zipSync({ "assets/play.js": new Uint8Array() })),
      GamePlayerError
    );
  });
});
