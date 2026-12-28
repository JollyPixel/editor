// Import Internal Dependencies
import type { PhysicsBackend } from "./PhysicsWorld.ts";

// CONSTANTS
export const PHYSICS_CONTRACT = 1;

export interface PhysicsBackendModule {
  readonly contract: number;

  load(): Promise<PhysicsBackend>;
}
