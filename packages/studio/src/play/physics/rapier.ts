// Import Third-party Dependencies
import type { PhysicsBackend } from "@jolly-pixel/physics";
import { RapierBackend } from "@jolly-pixel/physics.rapier";

export function loadBackend(): Promise<PhysicsBackend> {
  return RapierBackend.load();
}
