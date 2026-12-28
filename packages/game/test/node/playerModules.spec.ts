// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SCRIPT_IMPORTS } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { physicsImport } from "#src/manifest/PhysicsImports.ts";
import { PLAYER_MODULES } from "#src/node/playerModules.ts";
import { BUILT_IN_PHYSICS_ENGINES } from "#src/settings/GameSettings.ts";

describe("PLAYER_MODULES", () => {
  test("names every module a script may import and every built-in physics engine", () => {
    assert.deepEqual(
      Object.keys(PLAYER_MODULES).sort(),
      [
        ...SCRIPT_IMPORTS.modules,
        ...BUILT_IN_PHYSICS_ENGINES.map(physicsImport)
      ].sort()
    );
  });
});
