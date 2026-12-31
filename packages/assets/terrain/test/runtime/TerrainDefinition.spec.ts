// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import type { PhysicsWorld } from "@jolly-pixel/physics";
import { PhysicsSystem } from "@jolly-pixel/physics/ecs";
import type { TerrainSource } from "@jolly-pixel/terrain.renderer/engine";

// Import Internal Dependencies
import {
  RUNTIME_COMPONENTS,
  TERRAIN_DEFINITION
} from "#src/runtime/index.ts";
import { GameTerrain } from "#src/runtime/GameTerrain.ts";
import { makeActor } from "../helpers/engineActor.ts";
import { packedStrip } from "../helpers/packedTerrain.ts";
import { fakePhysicsWorld } from "../helpers/physicsWorld.ts";

function createTerrain(
  actor: Actor,
  source: TerrainSource | null,
  data: Systems.JSONObject = {},
  mode: Systems.SceneMode = "play"
) {
  return TERRAIN_DEFINITION.create(
    actor,
    TERRAIN_DEFINITION.parse(data),
    {
      mode,
      preview: false,
      bindings: Systems.ComponentBindings.NONE,
      assets: new Systems.ComponentAssets(
        TERRAIN_DEFINITION.assets,
        { terrain: { id: "island", kind: "terrain" } },
        { resolve: <TValue>() => source as TValue }
      )
    }
  );
}

describe("TerrainDefinition", () => {
  it("parses missing or invalid fields to their defaults", () => {
    assert.deepEqual(TERRAIN_DEFINITION.parse({ castShadow: "yes", collision: true }), {
      castShadow: false,
      receiveShadow: false,
      collision: true
    });
  });

  it("uses physics only for a terrain whose collision is on", () => {
    const usesPhysics = RUNTIME_COMPONENTS.usesPhysics?.[TERRAIN_DEFINITION.type];

    assert.equal(usesPhysics?.({ collision: true }), true);
    assert.equal(usesPhysics?.({}), false);
  });

  it("creates nothing while the terrain slot is empty", () => {
    assert.equal(createTerrain(makeActor(), null), null);
  });

  it("builds the ground of a terrain whose collision is on, in play mode only", () => {
    const source = new GameTerrain(packedStrip(2), new Map());
    const cases = [
      [{ collision: true }, "play"],
      [{ collision: true }, "edit"],
      [{}, "play"]
    ] as const;

    const built = cases.map(([data, mode]) => {
      const actor = makeActor();
      const { world, bodies } = fakePhysicsWorld();
      new PhysicsSystem(actor.world, world as unknown as PhysicsWorld);
      const renderer = createTerrain(actor, source, { ...data, castShadow: true }, mode);
      assert.ok(renderer);
      assert.equal(renderer.view.castShadow, true);
      renderer.update();
      const count = bodies.size;
      renderer.actor.removeComponent(renderer);
      renderer.actor.world.sceneManager.endFrame();
      assert.equal(bodies.size, 0);

      return count;
    });

    assert.deepEqual(built, [2, 0, 0]);
  });
});
