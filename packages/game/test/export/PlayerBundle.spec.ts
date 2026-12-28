// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PlayerBundle } from "#src/export/PlayerBundle.ts";
import { physicsImport } from "#src/manifest/PhysicsImports.ts";
import { PlayerPage } from "#src/play/PlayerPage.ts";

// CONSTANTS
const kPlayer = new PlayerBundle({
  page: new PlayerPage("<head></head>", {
    three: "./assets/three.js",
    [physicsImport("rapier")]: "./assets/rapier.js",
    [physicsImport("box3d")]: "./assets/box3d.js"
  }).toString(),
  files: ["three.js", "solver.js", "rapier.js", "rapier.wasm", "box3d.js"].map(
    (name) => [`assets/${name}`, new Uint8Array()] as const
  ),
  physics: {
    rapier: ["assets/rapier.js", "assets/rapier.wasm", "assets/solver.js"],
    box3d: ["assets/box3d.js", "assets/solver.js"]
  }
});

describe("PlayerBundle", () => {
  test("keeps the import and the files of one physics engine, those it shares included", () => {
    for (const [engine, imported, loaded] of [
      ["rapier", [physicsImport("rapier")], ["assets/solver.js", "assets/rapier.js", "assets/rapier.wasm"]],
      ["box3d", [physicsImport("box3d")], ["assets/solver.js", "assets/box3d.js"]],
      ["@acme/physics.jolt", [], []]
    ] as const) {
      const { page, files } = kPlayer.withPhysics(engine);

      assert.deepEqual(
        Object.keys(PlayerPage.parse(page).imports),
        ["three", ...imported]
      );
      assert.deepEqual([...files.keys()], ["assets/three.js", ...loaded]);
    }
  });
});
