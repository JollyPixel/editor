// Import Third-party Dependencies
import type { PhysicsBackend } from "@jolly-pixel/physics";
import {
  PhysicsSystem,
  type EngineWorld
} from "@jolly-pixel/physics/ecs";
import type {
  PhysicsEngine,
  PhysicsSection
} from "@jolly-pixel/server";

interface BackendModule {
  loadBackend(): Promise<PhysicsBackend>;
}

// CONSTANTS
const kBackends: Record<PhysicsEngine, () => Promise<BackendModule>> = {
  rapier: () => import("./physics/rapier.ts"),
  box3d: () => import("./physics/box3d.ts")
};

export async function attachPhysics(
  world: EngineWorld,
  physics: PhysicsSection
): Promise<void> {
  const { loadBackend } = await kBackends[physics.engine]();

  PhysicsSystem.attach(world, await loadBackend(), {
    gravity: physics.gravity
  });
}
