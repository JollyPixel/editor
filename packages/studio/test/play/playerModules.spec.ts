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
  PLAYER_STATS_STREAM_SOURCE,
  playerPhysicsSource
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  contributedRuntimePackages
} from "../../src/play/runtimeContributions.ts";

// CONSTANTS
const kStudioRoot = new URL("../../", import.meta.url);

describe("player modules", () => {
  test("live where a game export keeps or leaves them out", () => {
    for (const source of [
      ...PHYSICS_ENGINES.map(playerPhysicsSource),
      PLAYER_STATS_STREAM_SOURCE
    ]) {
      assert.ok(existsSync(new URL(source, kStudioRoot)), source);
    }
  });
});

describe("contributedRuntimePackages", () => {
  test("names the package that declares the field without the export", () => {
    assert.throws(
      () => contributedRuntimePackages([
        {
          name: "@jolly-pixel/editor.model",
          module: {}
        }
      ]),
      {
        name: "TypeError",
        message: "\"@jolly-pixel/editor.model\" declares \"jollypixel.runtime\" " +
          "but does not export \"RUNTIME_COMPONENTS\"."
      }
    );
  });
});
