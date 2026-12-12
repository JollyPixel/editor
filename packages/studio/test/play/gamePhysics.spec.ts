// Import Node.js Dependencies
import { existsSync } from "node:fs";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PHYSICS_ENGINES,
  playerPhysicsSource
} from "@jolly-pixel/server";

// CONSTANTS
const kStudioRoot = new URL("../../", import.meta.url);

describe("gamePhysics", () => {
  test("loads every engine from the module a game export keeps for it", () => {
    for (const engine of PHYSICS_ENGINES) {
      assert.ok(
        existsSync(new URL(playerPhysicsSource(engine), kStudioRoot)),
        `no player module for ${engine}`
      );
    }
  });
});
