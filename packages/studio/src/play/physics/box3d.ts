// Import Third-party Dependencies
import type { PhysicsBackend } from "@jolly-pixel/physics";
import { Box3DBackend } from "@jolly-pixel/physics.box3d";

export function loadBackend(): Promise<PhysicsBackend> {
  return Box3DBackend.load();
}
