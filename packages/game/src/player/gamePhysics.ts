// Import Third-party Dependencies
import {
  PHYSICS_CONTRACT,
  type PhysicsBackend,
  type PhysicsBackendModule
} from "@jolly-pixel/physics";
import {
  PhysicsSystem,
  type EngineWorld
} from "@jolly-pixel/physics/ecs";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { physicsImport } from "../manifest/PhysicsImports.ts";
import type {
  PhysicsEngine,
  PhysicsSection
} from "../settings/GameSettings.ts";

interface BackendExports {
  PHYSICS_BACKEND?: PhysicsBackendModule;
}

export async function attachPhysics(
  world: EngineWorld,
  physics: PhysicsSection
): Promise<void> {
  const { engine, gravity } = physics;

  PhysicsSystem.attach(world, await loadBackend(engine), { gravity });
}

async function loadBackend(
  engine: PhysicsEngine
): Promise<PhysicsBackend> {
  const specifier = physicsImport(engine);
  try {
    const { PHYSICS_BACKEND: backend }: BackendExports = await import(
      /* @vite-ignore */
      specifier
    );
    if (backend === undefined) {
      throw new TypeError("its module does not export \"PHYSICS_BACKEND\"");
    }
    if (backend.contract !== PHYSICS_CONTRACT) {
      throw new TypeError(
        `it implements physics contract ${backend.contract}, the player needs ${PHYSICS_CONTRACT}`
      );
    }

    return await backend.load();
  }
  catch (error) {
    throw new Error(
      `The physics engine "${engine}" cannot be loaded: ${errorMessage(error)}`,
      { cause: error }
    );
  }
}
