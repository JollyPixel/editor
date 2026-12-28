// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BuiltPlayer } from "#src/game/node/BuiltPlayer.ts";
import { physicsImport } from "#src/game/PhysicsImports.ts";
import { PlayerPage } from "#src/game/PlayerPage.ts";
import { BUILT_IN_PHYSICS_ENGINES } from "#src/project/ProjectSections.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kPage = [
  "<html><head>",
  "<script type=\"importmap\">{\"imports\":{" +
  "\"three\":\"../assets/player-three-f6.js\"," +
  "\"jolly:physics/rapier\":\"../assets/rapier-c3.js\"," +
  "\"jolly:physics/box3d\":\"../assets/box3d-g7.js\"}}</script>",
  "<script type=\"module\" crossorigin src=\"../assets/play-a1.js\"></script>",
  "<link rel=\"stylesheet\" href=\"../assets/play-a1.css\">",
  "</head><body></body></html>"
].join("\n");
const kBuild = {
  "play/index.html": {
    file: "assets/play-a1.js",
    imports: ["_three-b2.js"],
    dynamicImports: ["src/play/report/PlayStatsStream.ts"],
    css: ["assets/play-a1.css"]
  },
  "_three-b2.js": {
    file: "assets/three-b2.js"
  },
  "src/play/modules/physics-rapier.ts": {
    file: "assets/rapier-c3.js",
    imports: ["_three-b2.js"],
    assets: ["assets/rapier-d4.wasm"]
  },
  "src/play/modules/physics-box3d.ts": {
    file: "assets/box3d-g7.js",
    imports: ["_three-b2.js"]
  },
  "src/play/report/PlayStatsStream.ts": {
    file: "assets/PlayStatsStream-h8.js"
  },
  "src/play/modules/three.ts": {
    file: "assets/player-three-f6.js",
    imports: ["_three-b2.js"]
  },
  "index.html": {
    file: "assets/shell-e5.js",
    imports: ["_three-b2.js"]
  }
};

describe("BuiltPlayer", () => {
  test("bundles the play page with only the files it, its import map and its physics load", async() => {
    await using shell = await TempFolder.create();
    await shell.write(".vite/manifest.json", kBuild);
    await shell.write("play/index.html", kPage);
    for (const { file, css = [], assets = [] } of Object.values<{
      file: string;
      css?: string[];
      assets?: string[];
    }>(kBuild)) {
      for (const built of [file, ...css, ...assets]) {
        await shell.write(built, built);
      }
    }
    const loaded = [
      "assets/play-a1.css",
      "assets/play-a1.js",
      "assets/player-three-f6.js",
      "assets/three-b2.js"
    ];

    for (const [engines, physics] of [
      [BUILT_IN_PHYSICS_ENGINES, ["assets/box3d-g7.js", "assets/rapier-c3.js", "assets/rapier-d4.wasm"]],
      [["box3d"], ["assets/box3d-g7.js"]],
      [["@acme/physics.jolt"], []]
    ] as const) {
      const { page, files } = await new BuiltPlayer(shell.path).bundle(engines);

      assert.deepEqual(
        Object.keys(PlayerPage.parse(page).imports),
        [
          "three",
          ...BUILT_IN_PHYSICS_ENGINES
            .filter((engine) => physics.some((file) => file.includes(engine)))
            .map(physicsImport)
        ]
      );
      assert.deepEqual([...files.keys()].sort(), [...loaded, ...physics].sort());
      assert.equal(new TextDecoder().decode(files.get(loaded[0])), loaded[0]);
    }
  });

  test("asks to build the studio when the build is missing", async() => {
    await using shell = await TempFolder.create();

    await assert.rejects(new BuiltPlayer(shell.path).bundle(BUILT_IN_PHYSICS_ENGINES), {
      name: "GamePlayerError",
      message: /build the studio/
    });
  });
});
