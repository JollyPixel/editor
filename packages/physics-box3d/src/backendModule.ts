// Import Third-party Dependencies
import type { PhysicsBackendModule } from "@jolly-pixel/physics";

// Import Internal Dependencies
import { Box3DBackend } from "./Box3DBackend.ts";

// CONSTANTS
export const PHYSICS_BACKEND: PhysicsBackendModule = {
  contract: 1,
  load: () => Box3DBackend.load()
};
