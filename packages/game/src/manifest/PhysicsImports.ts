// Import Internal Dependencies
import {
  isBuiltInPhysics,
  type PhysicsEngine
} from "../settings/GameSettings.ts";
import { GAME_ROUTES } from "../routes/gameRoutes.ts";
import type { ModuleImports } from "./ModuleImports.ts";

// CONSTANTS
const kPrefix = "jolly:physics/";

export function physicsImport(
  engine: PhysicsEngine
): string {
  return `${kPrefix}${engine}`;
}

export function packagedPhysicsImports(
  engine: PhysicsEngine,
  base: string
): ModuleImports {
  return isBuiltInPhysics(engine) ?
    {} :
    { [physicsImport(engine)]: `${base}${GAME_ROUTES.physics.path}` };
}

export function importedPhysics(
  specifier: string
): PhysicsEngine | null {
  return specifier.startsWith(kPrefix) ?
    specifier.slice(kPrefix.length) :
    null;
}
