// Import Internal Dependencies
import {
  isBuiltInPhysics,
  type PhysicsEngine
} from "../project/ProjectSections.ts";
import { GAME_ROUTES } from "./api.ts";
import type { ModuleImports } from "./PlayerPage.ts";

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

export function isPhysicsImport(
  specifier: string
): boolean {
  return specifier.startsWith(kPrefix);
}
