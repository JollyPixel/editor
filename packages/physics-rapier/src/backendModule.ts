// Import Third-party Dependencies
import type { PhysicsBackendModule } from "@jolly-pixel/physics";

// Import Internal Dependencies
import { RapierBackend } from "./RapierBackend.ts";

// CONSTANTS
export const PHYSICS_BACKEND: PhysicsBackendModule = {
  contract: 1,
  load: () => RapierBackend.load()
};
