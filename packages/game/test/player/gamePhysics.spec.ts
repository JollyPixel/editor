// Import Node.js Dependencies
import { registerHooks } from "node:module";
import {
  after,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import { PHYSICS_CONTRACT } from "@jolly-pixel/physics";
import { PhysicsSystem } from "@jolly-pixel/physics/ecs";

// Import Internal Dependencies
import { physicsImport } from "#src/manifest/PhysicsImports.ts";
import { attachPhysics } from "#src/player/gamePhysics.ts";
import { DEFAULT_PHYSICS } from "#src/settings/GameSettings.ts";

// CONSTANTS
const kModules = new Map([
  ["@acme/physics.jolt", `export const PHYSICS_BACKEND = {
    contract: ${PHYSICS_CONTRACT},
    load: async() => ({ name: "jolt", createWorld: (options) => options })
  };`],
  ["@acme/physics.next", `export const PHYSICS_BACKEND = {
    contract: ${PHYSICS_CONTRACT + 1},
    load: () => Promise.reject(new Error("loaded"))
  };`],
  ["@acme/physics.broken", `export const PHYSICS_BACKEND = {
    contract: ${PHYSICS_CONTRACT},
    load: () => Promise.reject(new Error("no WebAssembly"))
  };`],
  ["@acme/not-physics", "export {};"],
  ["@acme/unbundled", "import \"@acme/math\";"]
].map(([engine, code]) => [
  physicsImport(engine),
  `data:text/javascript,${encodeURIComponent(code)}`
]));

describe("attachPhysics", () => {
  const hooks = registerHooks({
    resolve: (specifier, context, nextResolve) => nextResolve(
      kModules.get(specifier) ?? specifier,
      context
    )
  });
  after(() => hooks.deregister());

  test("creates the world from the module the import map names for the engine", async() => {
    const world = new Systems.HeadlessWorld();
    const { gravity } = DEFAULT_PHYSICS;

    await attachPhysics(world, {
      engine: "@acme/physics.jolt",
      gravity
    });

    assert.deepEqual(PhysicsSystem.require(world).physics, { gravity });
  });

  test("names the engine it cannot load, and why", async() => {
    for (const [engine, reason] of [
      ["@acme/physics.next", /physics contract 2, the player needs 1/],
      ["@acme/physics.broken", /no WebAssembly/],
      ["@acme/not-physics", /does not export "PHYSICS_BACKEND"/],
      ["@acme/unbundled", /@acme\/math/],
      ["@acme/missing", /jolly:/]
    ] as const) {
      await assert.rejects(
        attachPhysics(new Systems.HeadlessWorld(), {
          ...DEFAULT_PHYSICS,
          engine
        }),
        (error: Error) => error.message.startsWith(
          `The physics engine "${engine}" cannot be loaded: `
        ) && reason.test(error.message),
        engine
      );
    }
  });
});
