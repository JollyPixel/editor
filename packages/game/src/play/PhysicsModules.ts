// Import Internal Dependencies
import { PhysicsPackageError } from "../errors/PhysicsPackageError.ts";
import type { PhysicsEngine } from "../settings/GameSettings.ts";

export interface PhysicsModules {
  module(
    engine: PhysicsEngine
  ): Promise<Uint8Array>;
}

// CONSTANTS
export const BUILT_IN_PHYSICS_ONLY: PhysicsModules = {
  module: (engine) => Promise.reject(new PhysicsPackageError(
    `the project has no physics engine "${engine}" installed`
  ))
};
