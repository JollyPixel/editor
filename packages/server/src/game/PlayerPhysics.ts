// Import Internal Dependencies
import type { PhysicsEngine } from "../project/ProjectSections.ts";

// CONSTANTS
const kSourceDirectory = "src/play/physics";

export function playerPhysicsSource(
  engine: PhysicsEngine
): string {
  return `${kSourceDirectory}/${engine}.ts`;
}
