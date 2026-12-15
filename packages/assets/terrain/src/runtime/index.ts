// Import Third-party Dependencies
import type { ThreeComponentPackage } from "@jolly-pixel/backend.three";
import { PhysicsSystem } from "@jolly-pixel/physics/ecs";
import { TerrainCollider } from "@jolly-pixel/terrain.renderer";
import {
  TERRAIN_SOURCE,
  TerrainDefinition
} from "@jolly-pixel/terrain.renderer/engine";
import * as THREE from "three";

// Import Internal Dependencies
import { TerrainLoader } from "./TerrainLoader.ts";

export * from "./focusPointsOfInterest.ts";
export * from "./TerrainMaterialBridge.ts";

// CONSTANTS
export const TERRAIN_DEFINITION = new TerrainDefinition({
  collider: (actor, terrain) => new TerrainCollider({
    world: PhysicsSystem.require(actor.world).ownedBodies(actor),
    terrain,
    placement: new THREE.Matrix4().fromArray(actor.transform.global.matrix)
  })
});

export const RUNTIME_COMPONENTS: ThreeComponentPackage = {
  definitions: [TERRAIN_DEFINITION],
  loaders: [
    {
      type: TERRAIN_SOURCE,
      create: (manager) => new TerrainLoader(manager)
    }
  ],
  usesPhysics: {
    [TERRAIN_DEFINITION.type]: (data) => TERRAIN_DEFINITION.parse(data).collision
  }
};
